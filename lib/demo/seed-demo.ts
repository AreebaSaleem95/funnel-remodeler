/**
 * Reusable Demo Dataset Seeder & Safe Reset Service (Oakline Kitchen & Bath).
 *
 * Strictly restricted to demo tenants (`tenant.isDemo === true`).
 * Populates realistic kitchen & bathroom homeowner leads, simulated emails,
 * Day 1/3/7 follow-ups, Cal.com bookings, Demo Google Sheet rows, Demo Zapier webhook logs,
 * and 1 realistic failed webhook delivery ready for live Retry demonstration.
 */

import crypto from "crypto";
import type { PrismaClient, Tenant } from "@prisma/client";
import {
  renderFollowUpDay1Email,
  renderOwnerNotificationEmail,
  renderVisitConfirmationEmail,
} from "@/emails/templates";
import { getAppConfig } from "@/lib/config";
import {
  appendLeadToDemoGoogleSheet,
  DEFAULT_DEMO_SHEET_NAME,
  DEFAULT_DEMO_SPREADSHEET_ID,
  DEFAULT_DEMO_WEBHOOK_SECRET,
  DEFAULT_DEMO_WEBHOOK_URL,
  deliverDemoWebhookRequest,
} from "@/lib/demo/demo-integrations";
import { buildDeliveryIdempotencyKey } from "@/lib/integrations/delivery-service";
import { buildOutboundLeadWebhookPayload } from "@/lib/integrations/webhook";
import {
  buildFollowUpIdempotencyKey,
  calculateFollowUpTimestampUtc,
} from "@/lib/scheduler/policy";
import { scheduleVisitRemindersForBooking } from "@/lib/scheduler/visit-reminders";

interface SeedLeadSpec {
  fullName: string;
  email: string;
  phone: string;
  zipCode: string;
  projectType: "kitchen" | "bathroom" | "both";
  propertyType: "single_family" | "townhouse" | "condo";
  budget: string;
  projectTimeline: "immediately" | "1_3_months" | "3_6_months" | "flexible";
  projectDescription: string;
  bookingStatus: "not_booked" | "booked";
  followUpStatus: "pending" | "in_progress" | "suppressed" | "unsubscribed";
  hoursAgo: number;
  day1Sent: boolean;
  unsubscribed?: boolean;
  utmSource: string;
  utmCampaign: string;
  simulateWebhookFailure?: boolean;
}

const DEMO_LEADS_CATALOG: SeedLeadSpec[] = [
  {
    fullName: "Hannah Morales",
    email: "hannah.morales.demo@example.com",
    phone: "(512) 555-0176",
    zipCode: "78745",
    projectType: "both",
    propertyType: "townhouse",
    budget: "$50,000+",
    projectTimeline: "1_3_months",
    projectDescription:
      "[DEMO] Open-concept kitchen remodel with custom white oak island plus upstairs primary bath modernization.",
    bookingStatus: "not_booked",
    followUpStatus: "pending",
    hoursAgo: 2,
    day1Sent: false,
    utmSource: "google",
    utmCampaign: "austin-kitchen-bath-q4",
  },
  {
    fullName: "Trevor Caldwell",
    email: "trevor.caldwell.demo@example.com",
    phone: "(512) 555-0164",
    zipCode: "78704",
    projectType: "kitchen",
    propertyType: "single_family",
    budget: "$30,000–$50,000",
    projectTimeline: "immediately",
    projectDescription:
      "[DEMO] Full kitchen gut remodel — quartz waterfall countertops, shaker cabinetry, pantry pull-outs, and lighting.",
    bookingStatus: "not_booked",
    followUpStatus: "pending",
    hoursAgo: 5,
    day1Sent: false,
    utmSource: "meta",
    utmCampaign: "kitchen-remodel-retargeting",
    simulateWebhookFailure: true, // Ready for live manager "Retry" demo!
  },
  {
    fullName: "Claire Henderson",
    email: "claire.henderson.demo@example.com",
    phone: "(512) 555-0112",
    zipCode: "78704",
    projectType: "kitchen",
    propertyType: "single_family",
    budget: "$30,000–$50,000",
    projectTimeline: "1_3_months",
    projectDescription:
      "[DEMO] Full kitchen layout refresh with white oak island cabinetry, quartz counters, and recessed lighting.",
    bookingStatus: "not_booked",
    followUpStatus: "in_progress",
    hoursAgo: 36,
    day1Sent: true,
    utmSource: "google",
    utmCampaign: "austin-kitchen-search",
  },
  {
    fullName: "Marcus Bennett",
    email: "marcus.bennett.demo@example.com",
    phone: "(512) 555-0148",
    zipCode: "78731",
    projectType: "bathroom",
    propertyType: "single_family",
    budget: "$15,000–$30,000",
    projectTimeline: "immediately",
    projectDescription:
      "[DEMO] Primary bathroom walk-in frameless shower conversion, heated porcelain tile, and double vanity.",
    bookingStatus: "booked",
    followUpStatus: "suppressed",
    hoursAgo: 52,
    day1Sent: true,
    utmSource: "google",
    utmCampaign: "austin-bath-remodel",
  },
  {
    fullName: "Sophia Alvarez",
    email: "sophia.alvarez.demo@example.com",
    phone: "(512) 555-0129",
    zipCode: "78735",
    projectType: "bathroom",
    propertyType: "single_family",
    budget: "$30,000–$50,000",
    projectTimeline: "3_6_months",
    projectDescription:
      "[DEMO] Master suite spa bath upgrade with freestanding soaking tub, custom walnut vanity, and brass fixtures.",
    bookingStatus: "booked",
    followUpStatus: "suppressed",
    hoursAgo: 74,
    day1Sent: true,
    utmSource: "referral",
    utmCampaign: "past-client-referral",
  },
  {
    fullName: "David Okafor",
    email: "david.okafor.demo@example.com",
    phone: "(512) 555-0183",
    zipCode: "78702",
    projectType: "kitchen",
    propertyType: "condo",
    budget: "$15,000–$30,000",
    projectTimeline: "flexible",
    projectDescription:
      "[DEMO] Galley kitchen cabinetry upgrade, quartz backsplash, and new under-cabinet lighting.",
    bookingStatus: "not_booked",
    followUpStatus: "unsubscribed",
    hoursAgo: 92,
    day1Sent: true,
    unsubscribed: true,
    utmSource: "meta",
    utmCampaign: "condo-kitchen-refresh",
  },
];

export async function resetAndSeedDemoTenant(params: {
  db: PrismaClient;
  tenant: Tenant;
  actorId?: string | null;
}): Promise<{ leadsCreated: number; sheetRowsCreated: number; webhookEventsCreated: number }> {
  const { db, tenant } = params;
  if (!tenant.isDemo) {
    throw new Error("Refusing to reset a non-demo tenant.");
  }

  const config = getAppConfig();
  const now = new Date();

  // Preserve real configured Google Sheet ID / Zapier Catch Hook URL (from .env or saved tenant settings)
  // so demo resets never overwrite live demo-video integrations back to simulated endpoints.
  const envSheetId = (process.env.OAKLINE_DEMO_SPREADSHEET_ID || "").trim();
  const envSheetName = (process.env.OAKLINE_DEMO_SHEET_NAME || "").trim();
  const envWebhookUrl = (process.env.OAKLINE_DEMO_WEBHOOK_URL || "").trim();
  const envWebhookSecret = (process.env.OAKLINE_DEMO_WEBHOOK_SECRET || "").trim();

  const existingRealSheetId =
    tenant.googleSpreadsheetId &&
    !tenant.googleSpreadsheetId.toLowerCase().startsWith("demo_sheet_")
      ? tenant.googleSpreadsheetId.trim()
      : "";
  const existingRealWebhookUrl =
    tenant.webhookUrl && !tenant.webhookUrl.toLowerCase().startsWith("demo://zapier/")
      ? tenant.webhookUrl.trim()
      : "";

  const targetSpreadsheetId = envSheetId || existingRealSheetId || DEFAULT_DEMO_SPREADSHEET_ID;
  const targetSheetName = envSheetName || tenant.googleSheetName || DEFAULT_DEMO_SHEET_NAME;
  const targetWebhookUrl = envWebhookUrl || existingRealWebhookUrl || DEFAULT_DEMO_WEBHOOK_URL;
  const targetWebhookSecret =
    envWebhookSecret ||
    (existingRealWebhookUrl ? tenant.webhookSecret : null) ||
    DEFAULT_DEMO_WEBHOOK_SECRET;

  // 1. Delete existing demo data scoped strictly to this demo tenant
  await db.$transaction(async (tx) => {
    await tx.visitReminder.deleteMany({ where: { tenantId: tenant.id } });
    await tx.integrationDelivery.deleteMany({ where: { tenantId: tenant.id } });
    await tx.activityLog.deleteMany({ where: { tenantId: tenant.id } });
    await tx.booking.deleteMany({ where: { tenantId: tenant.id } });
    await tx.emailLog.deleteMany({ where: { tenantId: tenant.id } });
    await tx.scheduledFollowUp.deleteMany({ where: { tenantId: tenant.id } });
    await tx.lead.deleteMany({ where: { tenantId: tenant.id } });

    await tx.tenant.update({
      where: { id: tenant.id },
      data: {
        followUpEmailsEnabled: true,
        googleSheetsEnabled: true,
        googleSpreadsheetId: targetSpreadsheetId,
        googleSheetName: targetSheetName,
        webhookEnabled: true,
        webhookUrl: targetWebhookUrl,
        webhookSecret: targetWebhookSecret,
      },
    });
  });

  const refreshedTenant = await db.tenant.findUniqueOrThrow({ where: { id: tenant.id } });
  const brand = {
    name: refreshedTenant.name,
    primaryColor: refreshedTenant.primaryColor,
    bookingUrl: refreshedTenant.bookingUrl,
    phone: refreshedTenant.phone || "(512) 555-0194",
    serviceArea: refreshedTenant.serviceArea || "Greater Austin & Central Texas",
    isDemo: true,
  };

  let sheetRowsCreated = 0;
  let webhookEventsCreated = 0;

  // Insert oldest to newest so Google Sheet row numbers progress chronologically
  const orderedCatalog = [...DEMO_LEADS_CATALOG].reverse();

  for (const item of orderedCatalog) {
    const createdAt = new Date(now.getTime() - item.hoursAgo * 60 * 60 * 1000);
    const unsubToken = crypto.randomBytes(24).toString("hex");

    const lead = await db.lead.create({
      data: {
        tenantId: refreshedTenant.id,
        fullName: item.fullName,
        email: item.email,
        phone: item.phone,
        zipCode: item.zipCode,
        projectType: item.projectType,
        propertyType: item.propertyType,
        budget: item.budget,
        projectTimeline: item.projectTimeline,
        projectDescription: item.projectDescription,
        bookingStatus: item.bookingStatus,
        followUpStatus: item.followUpStatus,
        emailConsent: !item.unsubscribed,
        unsubscribeToken: unsubToken,
        unsubscribedAt: item.unsubscribed
          ? new Date(createdAt.getTime() + 30 * 3600 * 1000)
          : null,
        utmSource: item.utmSource,
        utmMedium: "cpc",
        utmCampaign: item.utmCampaign,
        isDemo: true,
        createdAt,
      },
    });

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
      unsubscribeUrl: `${config.appUrl}/api/unsubscribe?token=${unsubToken}`,
      adminLeadUrl: `${config.appUrl}/admin/leads/${lead.id}`,
    };

    const owner = renderOwnerNotificationEmail(brand, leadCtx);

    await db.emailLog.create({
      data: {
        tenantId: refreshedTenant.id,
        leadId: lead.id,
        emailType: "owner_notification",
        category: "transactional",
        recipient: refreshedTenant.ownerEmail,
        subject: owner.subject,
        htmlBody: owner.html,
        providerMessageId: `sim_demo_owner_${lead.id}`,
        idempotencyKey: `owner_notify:${refreshedTenant.id}:${lead.id}`,
        status: "simulated_sent",
        sentAt: new Date(createdAt.getTime() + 5000),
      },
    });

    // Follow-up Day 1, Day 3, Day 7 schedules
    for (const day of [1, 3, 7]) {
      const schedAt = calculateFollowUpTimestampUtc(createdAt, day);
      let status = "pending";
      let sentAt: Date | null = null;
      let errorMessage: string | null = null;

      if (day === 1 && item.day1Sent) {
        status = "sent";
        sentAt = schedAt;
      } else if (item.bookingStatus === "booked") {
        status = "cancelled";
        errorMessage = "Consultation booked";
      } else if (item.unsubscribed) {
        status = "suppressed";
        errorMessage = "Homeowner unsubscribed";
      }

      const followUp = await db.scheduledFollowUp.create({
        data: {
          tenantId: refreshedTenant.id,
          leadId: lead.id,
          sequenceDay: day,
          scheduledAt: schedAt,
          status,
          attempts: status === "sent" ? 1 : 0,
          sentAt,
          errorMessage,
          idempotencyKey: buildFollowUpIdempotencyKey(refreshedTenant.id, lead.id, day),
        },
      });

      if (day === 1 && item.day1Sent) {
        const day1Email = renderFollowUpDay1Email(brand, leadCtx);
        await db.emailLog.create({
          data: {
            tenantId: refreshedTenant.id,
            leadId: lead.id,
            scheduledFollowUpId: followUp.id,
            emailType: "follow_up_day_1",
            category: "marketing",
            recipient: lead.email,
            subject: day1Email.subject,
            htmlBody: day1Email.html,
            providerMessageId: `sim_demo_day1_${lead.id}`,
            idempotencyKey: followUp.idempotencyKey,
            status: "simulated_sent",
            sentAt: schedAt,
          },
        });
      }
    }

    if (item.bookingStatus === "booked") {
      const visitScheduledAt = new Date(now.getTime() + 48 * 3600 * 1000);
      const bookedAt = new Date(createdAt.getTime() + 28 * 3600 * 1000);
      const booking = await db.booking.create({
        data: {
          tenantId: refreshedTenant.id,
          leadId: lead.id,
          provider: "cal_com",
          externalBookingId: `cal_demo_${lead.id}`,
          status: "booked",
          bookedAt,
          visitScheduledAt,
          notes: "[DEMO] Free in-home design visit booked.",
        },
      });

      await scheduleVisitRemindersForBooking(db, {
        tenantId: refreshedTenant.id,
        leadId: lead.id,
        bookingId: booking.id,
        visitScheduledAt,
        now,
      });

      const visitConfirm = renderVisitConfirmationEmail(
        brand,
        leadCtx,
        visitScheduledAt,
        refreshedTenant.timezone,
      );
      await db.emailLog.create({
        data: {
          tenantId: refreshedTenant.id,
          leadId: lead.id,
          emailType: "visit_confirmation",
          category: "transactional",
          recipient: lead.email,
          subject: visitConfirm.subject,
          htmlBody: visitConfirm.html,
          providerMessageId: `sim_demo_visit_confirm_${booking.id}`,
          idempotencyKey: `visit_confirm:${refreshedTenant.id}:${booking.id}:${visitScheduledAt.getTime()}`,
          status: "simulated_sent",
          sentAt: bookedAt,
        },
      });
    }

    // 1) Owner Email Delivery record (always succeeded)
    await db.integrationDelivery.create({
      data: {
        tenantId: refreshedTenant.id,
        leadId: lead.id,
        destinationType: "owner_email",
        status: "success",
        attempts: 1,
        maxAttempts: 3,
        lastAttemptAt: new Date(createdAt.getTime() + 5000),
        succeededAt: new Date(createdAt.getTime() + 5000),
        externalReference: `sim_demo_owner_${lead.id}`,
        responseSnippet: "Simulated Resend delivery",
        idempotencyKey: buildDeliveryIdempotencyKey(refreshedTenant.id, lead.id, "owner_email"),
      },
    });

    // 2) Demo Google Sheets row + Delivery record
    const sheetRes = await appendLeadToDemoGoogleSheet({
      db,
      tenantId: refreshedTenant.id,
      lead,
      spreadsheetId: DEFAULT_DEMO_SPREADSHEET_ID,
      sheetName: DEFAULT_DEMO_SHEET_NAME,
    });
    if (sheetRes.success) sheetRowsCreated += 1;

    await db.integrationDelivery.create({
      data: {
        tenantId: refreshedTenant.id,
        leadId: lead.id,
        destinationType: "google_sheets",
        status: "success",
        attempts: 1,
        maxAttempts: 3,
        lastAttemptAt: new Date(createdAt.getTime() + 6000),
        succeededAt: new Date(createdAt.getTime() + 6000),
        httpStatus: 200,
        externalReference: sheetRes.externalReference ?? "Leads!appended (DEMO)",
        responseSnippet: sheetRes.responseSnippet ?? "Demo Google Sheet row appended",
        idempotencyKey: buildDeliveryIdempotencyKey(refreshedTenant.id, lead.id, "google_sheets"),
      },
    });

    // 3) Demo Zapier Webhook event + Delivery record (1 lead intentionally failed for live Retry demo)
    const webhookIdem = buildDeliveryIdempotencyKey(refreshedTenant.id, lead.id, "webhook");
    const payload = buildOutboundLeadWebhookPayload({
      lead,
      tenant: refreshedTenant,
      idempotencyKey: webhookIdem,
    });

    const webhookRes = await deliverDemoWebhookRequest({
      db,
      tenant: refreshedTenant,
      webhookUrl: DEFAULT_DEMO_WEBHOOK_URL,
      webhookSecret: DEFAULT_DEMO_WEBHOOK_SECRET,
      payload,
      leadId: lead.id,
      forceFailure: Boolean(item.simulateWebhookFailure),
    });
    webhookEventsCreated += 1;

    await db.integrationDelivery.create({
      data: {
        tenantId: refreshedTenant.id,
        leadId: lead.id,
        destinationType: "webhook",
        status: webhookRes.success ? "success" : "failed",
        attempts: 1,
        maxAttempts: 3,
        lastAttemptAt: new Date(createdAt.getTime() + 7000),
        succeededAt: webhookRes.success ? new Date(createdAt.getTime() + 7000) : null,
        httpStatus: webhookRes.httpStatus ?? 200,
        responseSnippet: webhookRes.responseSnippet ?? null,
        errorMessage: webhookRes.success
          ? null
          : "Demo Zapier webhook returned simulated HTTP 503 outage. Click Retry to verify recovery.",
        idempotencyKey: webhookIdem,
      },
    });

    if (item.simulateWebhookFailure && config.internalAlertEmail) {
      await db.emailLog.create({
        data: {
          tenantId: refreshedTenant.id,
          leadId: lead.id,
          emailType: "owner_notification",
          category: "transactional",
          recipient: config.internalAlertEmail,
          subject: `[Eta Logics Alert] webhook delivery failed for ${refreshedTenant.name}`,
          htmlBody: `<p>[DEMO] Webhook delivery failed for ${lead.fullName} (HTTP 503). Lead remains safely backed up in PostgreSQL and synced to Google Sheets. Open Admin Settings to retry.</p>`,
          providerMessageId: `sim_demo_alert_${lead.id}`,
          status: "simulated_sent",
          sentAt: new Date(createdAt.getTime() + 8000),
        },
      });
    }
  }

  await db.activityLog.create({
    data: {
      tenantId: refreshedTenant.id,
      actorId: params.actorId ?? null,
      action: "demo_environment_reset",
      description: `[DEMO] Reset and seeded ${orderedCatalog.length} fictional homeowner leads, Demo Google Sheet rows, and Demo Zapier webhook logs.`,
    },
  });

  return {
    leadsCreated: orderedCatalog.length,
    sheetRowsCreated,
    webhookEventsCreated,
  };
}
