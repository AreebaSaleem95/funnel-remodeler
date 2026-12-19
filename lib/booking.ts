import crypto from "crypto";
import type { PrismaClient, VisitReminder } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { SendAndLogEmailOutcome } from "@/lib/email/service";
import type { EmailTransport } from "@/lib/resend";
import { suppressPendingFollowUps } from "@/lib/scheduler/follow-up-scheduler";
import {
  cancelVisitRemindersForLead,
  scheduleVisitRemindersForBooking,
  sendVisitConfirmationEmail,
} from "@/lib/scheduler/visit-reminders";

export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): boolean {
  if (!secret || !signatureHeader) return false;
  const cleaned = signatureHeader.replace(/^sha256=/i, "").trim();
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const providedBuf = Buffer.from(cleaned, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export async function updateLeadBookingStatus(params: {
  db?: PrismaClient;
  transport?: EmailTransport;
  tenantId: string;
  leadId: string;
  bookingStatus: "not_booked" | "booked" | "cancelled";
  provider: "cal_com" | "manual_admin" | "oakline_calendar";
  externalBookingId?: string | null;
  visitScheduledAt?: Date | null;
  notes?: string | null;
  actorId?: string | null;
  now?: Date;
}) {
  const db = params.db ?? prisma;
  const now = params.now ?? new Date();

  const lead = await db.lead.findFirst({
    where: { id: params.leadId, tenantId: params.tenantId },
    include: { tenant: true },
  });
  if (!lead) {
    return null;
  }

  // Prevent cross-tenant collision & duplicate webhook processing on externalBookingId
  if (params.externalBookingId) {
    const existingBooking = await db.booking.findUnique({
      where: { externalBookingId: params.externalBookingId },
    });
    if (existingBooking) {
      if (existingBooking.tenantId !== params.tenantId) {
        return null;
      }
      const sameVisitTime =
        !params.visitScheduledAt ||
        (existingBooking.visitScheduledAt &&
          existingBooking.visitScheduledAt.getTime() === params.visitScheduledAt.getTime());
      if (existingBooking.status === params.bookingStatus && sameVisitTime) {
        return {
          lead,
          booking: existingBooking,
          duplicateWebhook: true,
          suppressedCount: 0,
          visitReminders: [] as VisitReminder[],
          visitConfirmationEmail: undefined as SendAndLogEmailOutcome | undefined,
        };
      }
    }
  }

  // Default to +48h if an admin marks Booked without picking a specific appointment timestamp
  const resolvedVisitAt =
    params.bookingStatus === "booked"
      ? (params.visitScheduledAt ?? new Date(now.getTime() + 48 * 60 * 60 * 1000))
      : undefined;

  const txResult = await db.$transaction(async (tx) => {
    const updatedLead = await tx.lead.update({
      where: { id: lead.id },
      data: {
        bookingStatus: params.bookingStatus,
      },
    });

    let booking = null;
    if (params.bookingStatus === "booked" || params.bookingStatus === "cancelled") {
      if (params.externalBookingId) {
        booking = await tx.booking.upsert({
          where: { externalBookingId: params.externalBookingId },
          update: {
            status: params.bookingStatus,
            bookedAt: params.bookingStatus === "booked" ? now : undefined,
            visitScheduledAt: resolvedVisitAt,
            cancelledAt: params.bookingStatus === "cancelled" ? now : null,
            notes: params.notes ?? undefined,
          },
          create: {
            tenantId: params.tenantId,
            leadId: lead.id,
            provider: params.provider,
            externalBookingId: params.externalBookingId,
            status: params.bookingStatus,
            bookedAt: params.bookingStatus === "booked" ? now : null,
            visitScheduledAt: resolvedVisitAt ?? null,
            cancelledAt: params.bookingStatus === "cancelled" ? now : null,
            notes: params.notes ?? null,
          },
        });
      } else {
        booking = await tx.booking.create({
          data: {
            tenantId: params.tenantId,
            leadId: lead.id,
            provider: params.provider,
            status: params.bookingStatus,
            bookedAt: params.bookingStatus === "booked" ? now : null,
            visitScheduledAt: resolvedVisitAt ?? null,
            cancelledAt: params.bookingStatus === "cancelled" ? now : null,
            notes: params.notes ?? null,
          },
        });
      }
    }

    let suppressedCount = 0;
    let visitReminders: VisitReminder[] = [];

    if (params.bookingStatus === "booked") {
      suppressedCount = await suppressPendingFollowUps({
        db: tx,
        tenantId: params.tenantId,
        leadId: lead.id,
        reason: `In-home design visit booked (${params.provider})`,
        followUpStatus: "cancelled",
        leadFollowUpStatus: "suppressed",
        actorId: params.actorId ?? null,
      });

      if (booking && resolvedVisitAt) {
        visitReminders = await scheduleVisitRemindersForBooking(tx, {
          tenantId: params.tenantId,
          leadId: lead.id,
          bookingId: booking.id,
          visitScheduledAt: resolvedVisitAt,
          now,
        });
      }
    } else if (params.bookingStatus === "cancelled") {
      await cancelVisitRemindersForLead(tx, {
        tenantId: params.tenantId,
        leadId: lead.id,
        reason: `In-home design visit cancelled (${params.provider})`,
      });
    }

    await tx.activityLog.create({
      data: {
        tenantId: params.tenantId,
        leadId: lead.id,
        actorId: params.actorId ?? null,
        action: `booking_${params.bookingStatus}`,
        description: `Booking status changed from '${lead.bookingStatus}' to '${params.bookingStatus}' via ${params.provider}.${
          visitReminders.length > 0 ? " Scheduled 24h & 2h email visit reminders." : ""
        }`,
        metadataJson: JSON.stringify({
          externalBookingId: params.externalBookingId ?? null,
          visitScheduledAt: resolvedVisitAt?.toISOString() ?? null,
          suppressedCount,
          remindersScheduled: visitReminders.filter((r) => r.status === "pending").length,
        }),
      },
    });

    return {
      lead: updatedLead,
      booking,
      duplicateWebhook: false,
      suppressedCount,
      visitReminders,
    };
  });

  // Send immediate transactional In-Home Design Visit Confirmation email once booked
  let visitConfirmationEmail: SendAndLogEmailOutcome | undefined;
  if (params.bookingStatus === "booked" && txResult.booking) {
    try {
      visitConfirmationEmail = await sendVisitConfirmationEmail({
        db,
        transport: params.transport,
        tenant: lead.tenant,
        lead: txResult.lead,
        booking: txResult.booking,
        now,
      });
    } catch (err) {
      console.error("[booking] Failed to send visit confirmation email:", err);
    }
  }

  return {
    ...txResult,
    visitConfirmationEmail,
  };
}

export async function processUnsubscribeToken(token: string, db: PrismaClient = prisma) {
  const lead = await db.lead.findUnique({
    where: { unsubscribeToken: token },
  });
  if (!lead) return null;

  if (lead.unsubscribedAt) {
    return { lead, alreadyUnsubscribed: true, suppressedCount: 0 };
  }

  const now = new Date();
  return db.$transaction(async (tx) => {
    const updatedLead = await tx.lead.update({
      where: { id: lead.id },
      data: {
        emailConsent: false,
        unsubscribedAt: now,
        followUpStatus: "unsubscribed",
      },
    });

    const suppressedCount = await suppressPendingFollowUps({
      db: tx,
      tenantId: lead.tenantId,
      leadId: lead.id,
      reason: "Homeowner unsubscribed from marketing follow-ups",
      followUpStatus: "suppressed",
      leadFollowUpStatus: "unsubscribed",
    });

    return {
      lead: updatedLead,
      alreadyUnsubscribed: false,
      suppressedCount,
    };
  });
}
