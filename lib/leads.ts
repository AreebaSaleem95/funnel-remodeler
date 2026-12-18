import crypto from "crypto";
import type {
  IntegrationDelivery,
  Lead,
  PrismaClient,
  ScheduledFollowUp,
  Tenant,
} from "@prisma/client";
import { renderCustomerConfirmationEmail } from "@/emails/templates";
import { resolveConsultationBookingUrl } from "@/lib/booking-url";
import { getAppConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { sendAndLogEmail, type SendAndLogEmailOutcome } from "@/lib/email/service";
import {
  enqueueLeadDeliveries,
  processPendingDeliveries,
  type DeliveryBatchResult,
  type DeliveryExecutors,
} from "@/lib/integrations/delivery-service";
import {
  sendHomeownerWhatsAppWelcome,
  type ChannelDispatchResult,
} from "@/lib/notifications/channels";
import type { EmailTransport } from "@/lib/resend";
import { scheduleFollowUpsForLead } from "@/lib/scheduler/follow-up-scheduler";
import {
  normalizeUsPhone,
  PROJECT_TYPE_LABELS,
  TIMELINE_LABELS,
  type QuoteRequestInput,
} from "@/lib/validation";

export interface CreateLeadResult {
  lead: Lead;
  duplicate: boolean;
  scheduledFollowUps: ScheduledFollowUp[];
  deliveries: IntegrationDelivery[];
  deliveryBatch?: DeliveryBatchResult;
  customerEmail?: SendAndLogEmailOutcome;
  ownerEmail?: SendAndLogEmailOutcome;
  whatsappWelcome?: ChannelDispatchResult;
}

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export async function createQuoteLead(params: {
  db?: PrismaClient;
  transport?: EmailTransport;
  executors?: DeliveryExecutors;
  tenant: Tenant;
  input: QuoteRequestInput;
  now?: Date;
  isDemo?: boolean;
}): Promise<CreateLeadResult> {
  const db = params.db ?? prisma;
  const now = params.now ?? new Date();
  const { tenant, input } = params;
  const normalizedPhone = normalizeUsPhone(input.phone) ?? input.phone;
  const effectivePropertyType = input.propertyType || "house";
  const effectiveBudget = input.budget || "Not specified";
  const cleanCity = (input.city || "").trim() || null;
  const cleanState = (input.state || "").trim() || null;
  const whatsappOptIn = input.whatsappOptIn ?? false;
  const locationLabel = cleanCity
    ? cleanState
      ? `${cleanCity}, ${cleanState} ${input.zipCode}`
      : `${cleanCity}, ${input.zipCode}`
    : input.zipCode;
  const trimmedDesc = (input.projectDescription || "").trim();
  const effectiveDescription =
    trimmedDesc.length > 0
      ? trimmedDesc
      : `${PROJECT_TYPE_LABELS[input.projectType]} consultation request (Timeline: ${TIMELINE_LABELS[input.projectTimeline]}, Location: ${locationLabel}).`;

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
    const [existingFollowUps, existingDeliveries] = await Promise.all([
      db.scheduledFollowUp.findMany({
        where: { tenantId: tenant.id, leadId: recentDuplicate.id },
        orderBy: { sequenceDay: "asc" },
      }),
      db.integrationDelivery.findMany({
        where: { tenantId: tenant.id, leadId: recentDuplicate.id },
        orderBy: { createdAt: "asc" },
      }),
    ]);
    return {
      lead: recentDuplicate,
      duplicate: true,
      scheduledFollowUps: existingFollowUps,
      deliveries: existingDeliveries,
    };
  }

  // Persist lead + durable delivery jobs + Day 1/3/7 follow-ups (only when consent & tenant toggle are ON) atomically
  const hasMarketingConsent = input.emailConsent ?? true;
  const shouldScheduleFollowUps = hasMarketingConsent && tenant.followUpEmailsEnabled;

  const { lead, scheduledFollowUps, deliveries } = await db.$transaction(async (tx) => {
    const createdLead = await tx.lead.create({
      data: {
        tenantId: tenant.id,
        fullName: input.fullName,
        email: input.email.toLowerCase(),
        phone: normalizedPhone,
        zipCode: input.zipCode,
        city: cleanCity,
        state: cleanState,
        projectType: input.projectType,
        propertyType: effectivePropertyType,
        budget: effectiveBudget,
        projectTimeline: input.projectTimeline,
        projectDescription: effectiveDescription,
        bookingStatus: "not_booked",
        followUpStatus: shouldScheduleFollowUps ? "pending" : "suppressed",
        emailConsent: hasMarketingConsent,
        whatsappOptIn,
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

    const schedules = shouldScheduleFollowUps
      ? await scheduleFollowUpsForLead(tx, createdLead, tenant)
      : [];

    const queuedDeliveries = await enqueueLeadDeliveries(tx, createdLead, tenant);

    const followUpNote = shouldScheduleFollowUps
      ? "Day 1, 3, and 7 follow-ups scheduled."
      : !tenant.followUpEmailsEnabled
        ? "Marketing follow-ups skipped (tenant follow-up toggle OFF)."
        : "Marketing follow-ups skipped (no email consent).";

    await tx.activityLog.create({
      data: {
        tenantId: tenant.id,
        leadId: createdLead.id,
        action: "lead_created",
        description: `New ${createdLead.projectType} quote request submitted by ${createdLead.fullName} (${createdLead.budget}). ${followUpNote}`,
        metadataJson: JSON.stringify({
          zipCode: createdLead.zipCode,
          city: cleanCity || undefined,
          state: cleanState || undefined,
          whatsappOptIn,
          budget: createdLead.budget,
          utmSource: createdLead.utmSource,
          emailConsent: hasMarketingConsent,
          followUpEmailsEnabled: tenant.followUpEmailsEnabled,
          destinations: queuedDeliveries.map((d) => d.destinationType),
        }),
      },
    });

    return {
      lead: createdLead,
      scheduledFollowUps: schedules,
      deliveries: queuedDeliveries,
    };
  });

  const effectiveEmailTransport = params.executors?.emailTransport ?? params.transport;
  const config = getAppConfig();

  // 1. Send immediate transactional Lead Submission Confirmation to the homeowner.
  // Wrapped safely so SMTP/provider outages NEVER block or fail lead capture.
  let customerEmail: SendAndLogEmailOutcome | undefined;
  try {
    const renderedConfirm = renderCustomerConfirmationEmail(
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

    customerEmail = await sendAndLogEmail({
      db,
      transport: effectiveEmailTransport,
      tenantId: tenant.id,
      leadId: lead.id,
      emailType: "customer_confirmation",
      category: "transactional",
      from: tenant.senderEmail,
      to: lead.email,
      subject: renderedConfirm.subject,
      html: renderedConfirm.html,
      text: renderedConfirm.text,
      idempotencyKey: `customer_confirm:${tenant.id}:${lead.id}`,
      now,
    });
  } catch (err) {
    console.error("[leads] Unexpected customer confirmation email error:", err);
  }

  // 1b. If homeowner explicitly opted into WhatsApp, send Meta-template WhatsApp welcome message.
  // Leads who did NOT tick WhatsApp are strictly skipped here (email only now; SMS after approval).
  let whatsappWelcome: ChannelDispatchResult | undefined;
  if (lead.whatsappOptIn) {
    try {
      whatsappWelcome = await sendHomeownerWhatsAppWelcome({
        db,
        tenant,
        lead,
        bookingUrl: resolveConsultationBookingUrl(tenant.bookingUrl),
      });
    } catch (err) {
      console.error("[leads] Unexpected WhatsApp welcome error:", err);
    }
  }

  // 2. Process durable lead deliveries immediately (owner_email ALWAYS + google_sheets / CRM webhook
  // if enabled). Each destination runs independently and never causes lead submission to fail.
  let deliveryBatch: DeliveryBatchResult | undefined;
  try {
    deliveryBatch = await processPendingDeliveries({
      db,
      tenantId: tenant.id,
      leadId: lead.id,
      now,
      executors: {
        ...params.executors,
        emailTransport: effectiveEmailTransport,
      },
    });
  } catch (err) {
    console.error("[leads] Unexpected integration delivery error:", err);
  }

  const latestOwnerLog = await db.emailLog.findFirst({
    where: {
      tenantId: tenant.id,
      leadId: lead.id,
      emailType: "owner_notification",
    },
    orderBy: { createdAt: "desc" },
  });

  const ownerEmail: SendAndLogEmailOutcome | undefined = latestOwnerLog
    ? {
        success: latestOwnerLog.status === "sent" || latestOwnerLog.status === "simulated_sent",
        duplicateSkipped: false,
        simulated: latestOwnerLog.status === "simulated_sent",
        emailLogId: latestOwnerLog.id,
        providerMessageId: latestOwnerLog.providerMessageId,
        errorMessage: latestOwnerLog.errorMessage ?? undefined,
      }
    : undefined;

  const updatedDeliveries = await db.integrationDelivery.findMany({
    where: { tenantId: tenant.id, leadId: lead.id },
    orderBy: { createdAt: "asc" },
  });

  return {
    lead,
    duplicate: false,
    scheduledFollowUps,
    deliveries: updatedDeliveries.length > 0 ? updatedDeliveries : deliveries,
    deliveryBatch,
    customerEmail,
    ownerEmail,
    whatsappWelcome,
  };
}
