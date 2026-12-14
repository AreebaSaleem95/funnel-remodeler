import crypto from "crypto";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { suppressPendingFollowUps } from "@/lib/scheduler/follow-up-scheduler";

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
  tenantId: string;
  leadId: string;
  bookingStatus: "not_booked" | "booked" | "cancelled";
  provider: "cal_com" | "manual_admin";
  externalBookingId?: string | null;
  notes?: string | null;
  actorId?: string | null;
  now?: Date;
}) {
  const db = params.db ?? prisma;
  const now = params.now ?? new Date();

  const lead = await db.lead.findFirst({
    where: { id: params.leadId, tenantId: params.tenantId },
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
      if (existingBooking.status === params.bookingStatus) {
        return {
          lead,
          booking: existingBooking,
          duplicateWebhook: true,
          suppressedCount: 0,
        };
      }
    }
  }

  return db.$transaction(async (tx) => {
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
            cancelledAt: params.bookingStatus === "cancelled" ? now : null,
            notes: params.notes ?? null,
          },
        });
      }
    }

    let suppressedCount = 0;
    if (params.bookingStatus === "booked") {
      suppressedCount = await suppressPendingFollowUps({
        db: tx,
        tenantId: params.tenantId,
        leadId: lead.id,
        reason: `Consultation booked (${params.provider})`,
        followUpStatus: "cancelled",
        leadFollowUpStatus: "suppressed",
        actorId: params.actorId ?? null,
      });
    }

    await tx.activityLog.create({
      data: {
        tenantId: params.tenantId,
        leadId: lead.id,
        actorId: params.actorId ?? null,
        action: `booking_${params.bookingStatus}`,
        description: `Booking status changed from '${lead.bookingStatus}' to '${params.bookingStatus}' via ${params.provider}.`,
        metadataJson: JSON.stringify({
          externalBookingId: params.externalBookingId ?? null,
          suppressedCount,
        }),
      },
    });

    return {
      lead: updatedLead,
      booking,
      duplicateWebhook: false,
      suppressedCount,
    };
  });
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
