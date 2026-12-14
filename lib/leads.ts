import crypto from "crypto";
import type { Lead, PrismaClient, ScheduledFollowUp, Tenant } from "@prisma/client";
import {
  renderCustomerConfirmationEmail,
  renderOwnerNotificationEmail,
} from "@/emails/templates";
import { getAppConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { sendAndLogEmail, type SendAndLogEmailOutcome } from "@/lib/email/service";
import type { EmailTransport } from "@/lib/resend";
import { scheduleFollowUpsForLead } from "@/lib/scheduler/follow-up-scheduler";
import { normalizeUsPhone, type QuoteRequestInput } from "@/lib/validation";

export interface CreateLeadResult {
  lead: Lead;
  duplicate: boolean;
  scheduledFollowUps: ScheduledFollowUp[];
  customerEmail?: SendAndLogEmailOutcome;
  ownerEmail?: SendAndLogEmailOutcome;
}

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export async function createQuoteLead(params: {
  db?: PrismaClient;
  transport?: EmailTransport;
  tenant: Tenant;
  input: QuoteRequestInput;
  now?: Date;
  isDemo?: boolean;
}): Promise<CreateLeadResult> {
  const db = params.db ?? prisma;
  const now = params.now ?? new Date();
  const { tenant, input } = params;
  const normalizedPhone = normalizeUsPhone(input.phone) ?? input.phone;
  const config = getAppConfig();

  // Duplicate submission protection: same tenant + email + projectType within 10 minutes
  const recentCutoff = new Date(now.getTime() - DUPLICATE_WINDOW_MS);
  const recentDuplicate = await db.lead.findFirst({
    where: {
      tenantId: tenant.id,
      email: input.email.toLowerCase(),
      projectType: input.projectType,
      createdAt: { gte: recentCutoff },
    },
    orderBy: { createdAt: "desc" },
  });

  if (recentDuplicate) {
    const existingFollowUps = await db.scheduledFollowUp.findMany({
      where: { tenantId: tenant.id, leadId: recentDuplicate.id },
      orderBy: { sequenceDay: "asc" },
    });
    return {
      lead: recentDuplicate,
      duplicate: true,
      scheduledFollowUps: existingFollowUps,
    };
  }

  // Persist lead + Day 1, 3, 7 scheduled follow-ups (only when marketing emailConsent is true) + activity atomically
  const hasMarketingConsent = input.emailConsent ?? true;
  const { lead, scheduledFollowUps } = await db.$transaction(async (tx) => {
    const createdLead = await tx.lead.create({
      data: {
        tenantId: tenant.id,
        fullName: input.fullName,
        email: input.email.toLowerCase(),
        phone: normalizedPhone,
        zipCode: input.zipCode,
        projectType: input.projectType,
        propertyType: input.propertyType,
        budget: input.budget,
        projectTimeline: input.projectTimeline,
        projectDescription: input.projectDescription,
        bookingStatus: "not_booked",
        followUpStatus: hasMarketingConsent ? "pending" : "suppressed",
        emailConsent: hasMarketingConsent,
        unsubscribeToken: crypto.randomBytes(24).toString("hex"),
        landingPageUrl: input.landingPageUrl || null,
        utmSource: input.utmSource || null,
        utmMedium: input.utmMedium || null,
        utmCampaign: input.utmCampaign || null,
        referrer: input.referrer || null,
        isDemo: params.isDemo ?? tenant.isDemo,
        createdAt: now,
      },
    });

    const schedules = hasMarketingConsent
      ? await scheduleFollowUpsForLead(tx, createdLead, tenant)
      : [];

    await tx.activityLog.create({
      data: {
        tenantId: tenant.id,
        leadId: createdLead.id,
        action: "lead_created",
        description: hasMarketingConsent
          ? `New ${createdLead.projectType} quote request submitted by ${createdLead.fullName} (${createdLead.budget}). Day 1, 3, and 7 follow-ups scheduled.`
          : `New ${createdLead.projectType} quote request submitted by ${createdLead.fullName} (${createdLead.budget}). Marketing follow-ups skipped (no email consent).`,
        metadataJson: JSON.stringify({
          zipCode: createdLead.zipCode,
          budget: createdLead.budget,
          utmSource: createdLead.utmSource,
          emailConsent: hasMarketingConsent,
        }),
      },
    });

    return { lead: createdLead, scheduledFollowUps: schedules };
  });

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

  // Trigger Email A (Customer Confirmation) & Email B (Owner Notification).
  // Failures are caught and logged — a saved lead is NEVER lost if Resend fails.
  const confirmRendered = renderCustomerConfirmationEmail(brand, leadCtx);
  const ownerRendered = renderOwnerNotificationEmail(brand, leadCtx);

  let customerEmail: SendAndLogEmailOutcome | undefined;
  let ownerEmail: SendAndLogEmailOutcome | undefined;

  try {
    customerEmail = await sendAndLogEmail({
      db,
      transport: params.transport,
      tenantId: tenant.id,
      leadId: lead.id,
      emailType: "customer_confirmation",
      category: "transactional",
      from: tenant.senderEmail,
      to: lead.email,
      subject: confirmRendered.subject,
      html: confirmRendered.html,
      text: confirmRendered.text,
      idempotencyKey: `confirm:${tenant.id}:${lead.id}`,
      now,
    });
  } catch (err) {
    console.error("[leads] Unexpected customer confirmation email error:", err);
  }

  try {
    ownerEmail = await sendAndLogEmail({
      db,
      transport: params.transport,
      tenantId: tenant.id,
      leadId: lead.id,
      emailType: "owner_notification",
      category: "transactional",
      from: tenant.senderEmail,
      to: tenant.ownerEmail,
      subject: ownerRendered.subject,
      html: ownerRendered.html,
      text: ownerRendered.text,
      idempotencyKey: `owner_notify:${tenant.id}:${lead.id}`,
      now,
    });
  } catch (err) {
    console.error("[leads] Unexpected owner notification email error:", err);
  }

  return {
    lead,
    duplicate: false,
    scheduledFollowUps,
    customerEmail,
    ownerEmail,
  };
}
