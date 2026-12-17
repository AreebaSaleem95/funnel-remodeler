/**
 * Durable In-Home Design Visit Confirmation & Reminder Engine.
 *
 * After a free in-home design visit is booked:
 *  1. Sends an immediate transactional Visit Confirmation email.
 *  2. Schedules durable 24-hour and 2-hour reminder emails in PostgreSQL (`visit_reminders`).
 *  3. Dispatches due reminders safely via `SELECT ... FOR UPDATE SKIP LOCKED` inside `/api/cron/follow-ups`.
 *
 * Channel policy: Email only for now; SMS reminders will only activate after A2P 10DLC carrier approval.
 */

import type { Booking, Lead, Prisma, PrismaClient, Tenant, VisitReminder } from "@prisma/client";
import {
  renderVisitConfirmationEmail,
  renderVisitReminder24hEmail,
  renderVisitReminder2hEmail,
} from "@/emails/templates";
import { getAppConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { sendAndLogEmail, type SendAndLogEmailOutcome } from "@/lib/email/service";
import type { EmailTransport } from "@/lib/resend";

export type VisitReminderType = "visit_reminder_24h" | "visit_reminder_2h";

export interface VisitReminderBatchResult {
  checked: number;
  claimed: number;
  sent: number;
  cancelled: number;
  retried: number;
  failed: number;
  errors: string[];
}

const REMINDER_OFFSETS: Array<{ type: VisitReminderType; hoursBefore: number }> = [
  { type: "visit_reminder_24h", hoursBefore: 24 },
  { type: "visit_reminder_2h", hoursBefore: 2 },
];

export function buildVisitReminderIdempotencyKey(
  tenantId: string,
  bookingId: string,
  reminderType: VisitReminderType,
  scheduledAt: Date,
): string {
  return `visit_rem:${tenantId}:${bookingId}:${reminderType}:${scheduledAt.getTime()}`;
}

export async function scheduleVisitRemindersForBooking(
  tx: Prisma.TransactionClient | PrismaClient,
  params: {
    tenantId: string;
    leadId: string;
    bookingId: string;
    visitScheduledAt: Date;
    now?: Date;
  },
): Promise<VisitReminder[]> {
  const now = params.now ?? new Date();
  const created: VisitReminder[] = [];

  for (const spec of REMINDER_OFFSETS) {
    const scheduledAt = new Date(
      params.visitScheduledAt.getTime() - spec.hoursBefore * 60 * 60 * 1000,
    );
    const idempotencyKey = buildVisitReminderIdempotencyKey(
      params.tenantId,
      params.bookingId,
      spec.type,
      scheduledAt,
    );

    const isStillInFuture = scheduledAt.getTime() > now.getTime();
    const record = await tx.visitReminder.upsert({
      where: {
        bookingId_reminderType: {
          bookingId: params.bookingId,
          reminderType: spec.type,
        },
      },
      update: {
        scheduledAt,
        channel: "email",
        status: isStillInFuture ? "pending" : "cancelled",
        errorMessage: isStillInFuture
          ? null
          : `Visit is less than ${spec.hoursBefore}h away; reminder skipped.`,
        idempotencyKey,
      },
      create: {
        tenantId: params.tenantId,
        leadId: params.leadId,
        bookingId: params.bookingId,
        reminderType: spec.type,
        channel: "email", // Email for now; SMS only after carrier approval
        scheduledAt,
        status: isStillInFuture ? "pending" : "cancelled",
        attempts: 0,
        maxAttempts: 3,
        errorMessage: isStillInFuture
          ? null
          : `Visit is less than ${spec.hoursBefore}h away; reminder skipped.`,
        idempotencyKey,
      },
    });
    created.push(record);
  }

  return created;
}

export async function cancelVisitRemindersForLead(
  tx: Prisma.TransactionClient | PrismaClient,
  params: { tenantId: string; leadId: string; reason: string },
): Promise<number> {
  const updated = await tx.visitReminder.updateMany({
    where: {
      tenantId: params.tenantId,
      leadId: params.leadId,
      status: { in: ["pending", "processing"] },
    },
    data: {
      status: "cancelled",
      errorMessage: params.reason,
    },
  });
  return updated.count;
}

export async function sendVisitConfirmationEmail(params: {
  db?: PrismaClient;
  transport?: EmailTransport;
  tenant: Tenant;
  lead: Lead;
  booking: Booking;
  now?: Date;
}): Promise<SendAndLogEmailOutcome> {
  const db = params.db ?? prisma;
  const now = params.now ?? new Date();
  const config = getAppConfig();
  const visitAt = params.booking.visitScheduledAt ?? new Date(now.getTime() + 48 * 3600 * 1000);

  const rendered = renderVisitConfirmationEmail(
    {
      name: params.tenant.name,
      primaryColor: params.tenant.primaryColor,
      bookingUrl: params.tenant.bookingUrl,
      phone: params.tenant.phone || "(512) 555-0194",
      serviceArea: params.tenant.serviceArea || "Greater Austin & Central Texas",
      isDemo: params.tenant.isDemo,
    },
    {
      id: params.lead.id,
      fullName: params.lead.fullName,
      email: params.lead.email,
      phone: params.lead.phone,
      zipCode: params.lead.zipCode,
      projectType: params.lead.projectType,
      propertyType: params.lead.propertyType,
      budget: params.lead.budget,
      projectTimeline: params.lead.projectTimeline,
      projectDescription: params.lead.projectDescription,
      createdAt: params.lead.createdAt,
      unsubscribeUrl: `${config.appUrl}/api/unsubscribe?token=${encodeURIComponent(params.lead.unsubscribeToken)}`,
      adminLeadUrl: `${config.appUrl}/admin/leads/${params.lead.id}`,
    },
    visitAt,
    params.tenant.timezone,
  );

  return sendAndLogEmail({
    db,
    transport: params.transport,
    tenantId: params.tenant.id,
    leadId: params.lead.id,
    emailType: "visit_confirmation",
    category: "transactional",
    from: params.tenant.senderEmail,
    to: params.lead.email,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    idempotencyKey: `visit_confirm:${params.tenant.id}:${params.booking.id}:${visitAt.getTime()}`,
    now,
  });
}

export async function processDueVisitReminders(options?: {
  db?: PrismaClient;
  transport?: EmailTransport;
  now?: Date;
  batchSize?: number;
  tenantId?: string;
}): Promise<VisitReminderBatchResult> {
  const db = options?.db ?? prisma;
  const now = options?.now ?? new Date();
  const batchSize = Math.min(Math.max(options?.batchSize ?? 25, 1), 100);
  const config = getAppConfig();

  const result: VisitReminderBatchResult = {
    checked: 0,
    claimed: 0,
    sent: 0,
    cancelled: 0,
    retried: 0,
    failed: 0,
    errors: [],
  };

  const claimedIds = await db.$transaction(async (tx) => {
    const rows = options?.tenantId
      ? await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id
          FROM visit_reminders
          WHERE status = 'pending'
            AND tenant_id = ${options.tenantId}
            AND scheduled_at <= ${now}
          ORDER BY scheduled_at ASC
          LIMIT ${batchSize}
          FOR UPDATE SKIP LOCKED
        `
      : await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id
          FROM visit_reminders
          WHERE status = 'pending'
            AND scheduled_at <= ${now}
          ORDER BY scheduled_at ASC
          LIMIT ${batchSize}
          FOR UPDATE SKIP LOCKED
        `;

    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return [];

    await tx.visitReminder.updateMany({
      where: { id: { in: ids }, status: "pending" },
      data: {
        status: "processing",
        attempts: { increment: 1 },
        lastAttemptAt: now,
      },
    });
    return ids;
  });

  result.checked = claimedIds.length;
  result.claimed = claimedIds.length;

  for (const reminderId of claimedIds) {
    const reminder = await db.visitReminder.findUnique({
      where: { id: reminderId },
      include: { tenant: true, lead: true, booking: true },
    });
    if (!reminder) continue;

    const { tenant, lead, booking } = reminder;

    if (!tenant.isActive || booking.status !== "booked" || lead.bookingStatus !== "booked") {
      await db.visitReminder.update({
        where: { id: reminder.id },
        data: { status: "cancelled", errorMessage: "Visit is no longer booked." },
      });
      result.cancelled += 1;
      continue;
    }

    const visitAt = booking.visitScheduledAt ?? now;
    const brand = {
      name: tenant.name,
      primaryColor: tenant.primaryColor,
      bookingUrl: tenant.bookingUrl,
      phone: tenant.phone || "(512) 555-0194",
      serviceArea: tenant.serviceArea || "Greater Austin & Central Texas",
      isDemo: tenant.isDemo,
    };
    const leadCtx = {
      id: lead.id,
      fullName: lead.fullName,
      email: lead.email,
      phone: lead.phone,
      zipCode: lead.zipCode,
      projectType: lead.projectType,
      propertyType: lead.propertyType,
      budget: lead.budget,
      projectTimeline: lead.projectTimeline,
      projectDescription: lead.projectDescription,
      createdAt: lead.createdAt,
      unsubscribeUrl: `${config.appUrl}/api/unsubscribe?token=${encodeURIComponent(lead.unsubscribeToken)}`,
      adminLeadUrl: `${config.appUrl}/admin/leads/${lead.id}`,
    };

    const is24h = reminder.reminderType === "visit_reminder_24h";
    const rendered = is24h
      ? renderVisitReminder24hEmail(brand, leadCtx, visitAt, tenant.timezone)
      : renderVisitReminder2hEmail(brand, leadCtx, visitAt, tenant.timezone);

    const outcome = await sendAndLogEmail({
      db,
      transport: options?.transport,
      tenantId: tenant.id,
      leadId: lead.id,
      emailType: is24h ? "visit_reminder_24h" : "visit_reminder_2h",
      category: "transactional",
      from: tenant.senderEmail,
      to: lead.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey: reminder.idempotencyKey,
      now,
    });

    if (outcome.success) {
      await db.visitReminder.update({
        where: { id: reminder.id },
        data: { status: "sent", sentAt: now, errorMessage: null },
      });
      await db.activityLog.create({
        data: {
          tenantId: tenant.id,
          leadId: lead.id,
          action: "visit_reminder_sent",
          description: `Sent ${is24h ? "24-hour" : "2-hour"} in-home design visit email reminder to ${lead.email}.`,
        },
      });
      result.sent += 1;
    } else {
      const errMsg = outcome.errorMessage || "Visit reminder email failed.";
      result.errors.push(`visitReminder=${reminder.id}: ${errMsg}`);
      if (reminder.attempts < reminder.maxAttempts) {
        const retryAt = new Date(now.getTime() + reminder.attempts * 10 * 60 * 1000);
        await db.visitReminder.update({
          where: { id: reminder.id },
          data: { status: "pending", scheduledAt: retryAt, errorMessage: errMsg.slice(0, 500) },
        });
        result.retried += 1;
      } else {
        await db.visitReminder.update({
          where: { id: reminder.id },
          data: { status: "failed", errorMessage: errMsg.slice(0, 500) },
        });
        result.failed += 1;
      }
    }
  }

  return result;
}
