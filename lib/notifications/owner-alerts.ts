/**
 * Owner Contact Tracking & 10-Minute Uncontacted Lead Reminder Engine.
 *
 * Step 7 workflow:
 *  1. Admin clicks "Mark as contacted" (`markLeadAsContacted`) -> records `contacted_at`.
 *  2. If a lead is still uncontacted 10+ minutes after creation (`contacted_at IS NULL`,
 *     `owner_reminder_sent_at IS NULL`, `booking_status = 'not_booked'`), sends a second
 *     owner reminder email ("Reminder: [name] has not been contacted yet.") and dispatches
 *     through any enabled extra owner alert channels (SMS/WhatsApp after carrier approval).
 *  3. Uses idempotency key `owner_10m_reminder:{tenantId}:{leadId}` so the 10-minute
 *     reminder is never duplicated.
 */

import type { PrismaClient } from "@prisma/client";
import { renderOwnerUncontactedReminderEmail } from "@/emails/templates";
import { resolveConsultationBookingUrl } from "@/lib/booking-url";
import { getAppConfig, resolveEffectiveOwnerEmail } from "@/lib/config";
import { prisma } from "@/lib/db";
import { sendAndLogEmail } from "@/lib/email/service";
import { dispatchExtraOwnerAlertChannels } from "@/lib/notifications/channels";
import type { EmailTransport } from "@/lib/resend";

export const OWNER_UNCONTACTED_REMINDER_DELAY_MS = 10 * 60 * 1000; // 10 minutes

export interface UncontactedReminderBatchResult {
  checked: number;
  sent: number;
  failed: number;
  errors: string[];
}

export async function markLeadAsContacted(params: {
  db?: PrismaClient;
  tenantId: string;
  leadId: string;
  actorId?: string | null;
  now?: Date;
}) {
  const db = params.db ?? prisma;
  const now = params.now ?? new Date();

  const existing = await db.lead.findFirst({
    where: { id: params.leadId, tenantId: params.tenantId },
  });
  if (!existing) return null;

  if (existing.contactedAt) {
    return { lead: existing, alreadyContacted: true };
  }

  const updated = await db.$transaction(async (tx) => {
    const lead = await tx.lead.update({
      where: { id: existing.id },
      data: { contactedAt: now },
    });
    await tx.activityLog.create({
      data: {
        tenantId: params.tenantId,
        leadId: lead.id,
        actorId: params.actorId ?? null,
        action: "lead_marked_contacted",
        description: `Lead ${lead.fullName} marked as contacted. 10-minute uncontacted reminder suppressed.`,
      },
    });
    return lead;
  });

  return { lead: updated, alreadyContacted: false };
}

export async function processUncontactedOwnerReminders(options?: {
  db?: PrismaClient;
  transport?: EmailTransport;
  now?: Date;
  batchSize?: number;
  tenantId?: string;
  leadId?: string;
  bypassTenMinuteDelay?: boolean;
}): Promise<UncontactedReminderBatchResult> {
  const db = options?.db ?? prisma;
  const now = options?.now ?? new Date();
  const batchSize = Math.min(Math.max(options?.batchSize ?? 25, 1), 100);
  const cutoff = new Date(now.getTime() - OWNER_UNCONTACTED_REMINDER_DELAY_MS);
  const config = getAppConfig();

  const result: UncontactedReminderBatchResult = {
    checked: 0,
    sent: 0,
    failed: 0,
    errors: [],
  };

  const candidates = await db.lead.findMany({
    where: {
      contactedAt: null,
      ownerReminderSentAt: null,
      bookingStatus: "not_booked",
      ...(options?.tenantId ? { tenantId: options.tenantId } : {}),
      ...(options?.leadId ? { id: options.leadId } : {}),
      ...(options?.bypassTenMinuteDelay ? {} : { createdAt: { lte: cutoff } }),
      tenant: { isActive: true },
    },
    include: { tenant: true },
    orderBy: { createdAt: "asc" },
    take: batchSize,
  });

  result.checked = candidates.length;

  for (const lead of candidates) {
    const { tenant } = lead;
    const rendered = renderOwnerUncontactedReminderEmail(
      {
        name: tenant.name,
        primaryColor: tenant.primaryColor,
        bookingUrl: resolveConsultationBookingUrl(tenant.bookingUrl),
        phone: tenant.phone || "(512) 555-0194",
        serviceArea: tenant.serviceArea || "Greater Austin & Central Texas",
        isDemo: tenant.isDemo,
      },
      {
        id: lead.id,
        fullName: lead.fullName,
        email: lead.email,
        phone: lead.phone,
        zipCode: lead.zipCode,
        city: lead.city,
        state: lead.state,
        projectType: lead.projectType,
        propertyType: lead.propertyType,
        budget: lead.budget,
        projectTimeline: lead.projectTimeline,
        projectDescription: lead.projectDescription,
        whatsappOptIn: lead.whatsappOptIn,
        emailConsent: lead.emailConsent,
        createdAt: lead.createdAt,
        unsubscribeUrl: `${config.appUrl}/api/unsubscribe?token=${encodeURIComponent(lead.unsubscribeToken)}`,
        adminLeadUrl: `${config.appUrl}/admin/leads/${lead.id}`,
      },
    );

    const outcome = await sendAndLogEmail({
      db,
      transport: options?.transport,
      tenantId: tenant.id,
      leadId: lead.id,
      emailType: "owner_uncontacted_reminder",
      category: "transactional",
      from: tenant.senderEmail,
      to: resolveEffectiveOwnerEmail(tenant.ownerEmail, config),
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey: `owner_10m_reminder:${tenant.id}:${lead.id}`,
      now,
    });

    if (outcome.success) {
      await db.lead.update({
        where: { id: lead.id },
        data: { ownerReminderSentAt: now },
      });

      // Dispatch through any enabled additional owner channels (SMS / WhatsApp after approval)
      await dispatchExtraOwnerAlertChannels({
        tenant,
        lead,
        kind: "uncontacted_10m_reminder",
        subject: rendered.subject,
        shortText: `${rendered.subject} Call ${lead.phone}.`,
      });

      await db.activityLog.create({
        data: {
          tenantId: tenant.id,
          leadId: lead.id,
          action: "owner_10m_reminder_sent",
          description: `Sent 10-minute uncontacted owner reminder email (${rendered.subject}).`,
        },
      });
      result.sent += 1;
    } else {
      result.failed += 1;
      if (outcome.errorMessage) result.errors.push(outcome.errorMessage);
    }
  }

  return result;
}
