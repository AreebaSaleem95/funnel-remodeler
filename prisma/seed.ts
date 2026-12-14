import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../lib/auth/session";
import { isPlaceholderValue } from "../lib/config";
import {
  renderCustomerConfirmationEmail,
  renderFollowUpDay1Email,
  renderOwnerNotificationEmail,
} from "../emails/templates";
import {
  buildFollowUpIdempotencyKey,
  calculateFollowUpTimestampUtc,
} from "../lib/scheduler/policy";

const prisma = new PrismaClient();

async function main() {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "").trim().toLowerCase();
  const adminPassword = (process.env.SEED_ADMIN_PASSWORD || "").trim();

  if (!adminEmail || !adminEmail.includes("@")) {
    throw new Error(
      "SEED_ADMIN_EMAIL must be set in your environment before seeding the first admin account.",
    );
  }
  if (adminPassword.length < 12 || isPlaceholderValue(adminPassword)) {
    throw new Error(
      "SEED_ADMIN_PASSWORD must be a non-placeholder password of at least 12 characters in your environment.",
    );
  }

  const tenant = await prisma.tenant.upsert({
    where: { slug: "oakline-kitchen-bath" },
    update: {
      name: "Oakline Kitchen & Bath",
      primaryColor: "#2F4F46",
      accentColor: "#1F2937",
      ownerEmail: process.env.OWNER_NOTIFICATION_EMAIL || "owner@oaklinekitchenbath.example.com",
      bookingUrl:
        process.env.BOOKING_URL || "https://cal.com/oakline-kitchen-bath/design-consultation",
      senderEmail:
        process.env.EMAIL_FROM || "Oakline Kitchen & Bath <quotes@oaklinekitchenbath.example.com>",
      phone: "(512) 555-0194",
      serviceArea: "Greater Austin & Central Texas (Demo Service Area)",
      timezone: "America/Chicago",
      isDemo: true,
      isActive: true,
    },
    create: {
      name: "Oakline Kitchen & Bath",
      slug: "oakline-kitchen-bath",
      primaryColor: "#2F4F46",
      accentColor: "#1F2937",
      ownerEmail: process.env.OWNER_NOTIFICATION_EMAIL || "owner@oaklinekitchenbath.example.com",
      bookingUrl:
        process.env.BOOKING_URL || "https://cal.com/oakline-kitchen-bath/design-consultation",
      senderEmail:
        process.env.EMAIL_FROM || "Oakline Kitchen & Bath <quotes@oaklinekitchenbath.example.com>",
      phone: "(512) 555-0194",
      serviceArea: "Greater Austin & Central Texas (Demo Service Area)",
      timezone: "America/Chicago",
      isDemo: true,
      isActive: true,
    },
  });

  await prisma.adminUser.upsert({
    where: { email: adminEmail },
    update: {
      tenantId: tenant.id,
      name: "Oakline Demo Coordinator",
      passwordHash: hashPassword(adminPassword),
      role: "owner",
      isActive: true,
    },
    create: {
      tenantId: tenant.id,
      email: adminEmail,
      name: "Oakline Demo Coordinator",
      passwordHash: hashPassword(adminPassword),
      role: "owner",
      isActive: true,
    },
  });

  // Seed fictional demo leads only if none exist yet for Oakline
  const existingCount = await prisma.lead.count({ where: { tenantId: tenant.id } });
  if (existingCount === 0) {
    const now = new Date();
    const demoLeads = [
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
      },
      {
        fullName: "Hannah Morales",
        email: "hannah.morales.demo@example.com",
        phone: "(512) 555-0176",
        zipCode: "78745",
        projectType: "both",
        propertyType: "townhouse",
        budget: "$50,000+",
        projectTimeline: "3_6_months",
        projectDescription:
          "[DEMO] Open-concept kitchen remodel plus upstairs guest bath modernization before fall.",
        bookingStatus: "not_booked",
        followUpStatus: "pending",
        hoursAgo: 4,
        day1Sent: false,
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
        hoursAgo: 80,
        day1Sent: true,
        unsubscribed: true,
      },
    ];

    const brand = {
      name: tenant.name,
      primaryColor: tenant.primaryColor,
      bookingUrl: tenant.bookingUrl,
      phone: tenant.phone || "(512) 555-0194",
      serviceArea: tenant.serviceArea || "Greater Austin & Central Texas",
      isDemo: true,
    };

    for (const item of demoLeads) {
      const createdAt = new Date(now.getTime() - item.hoursAgo * 60 * 60 * 1000);
      const unsubToken = crypto.randomBytes(24).toString("hex");
      const lead = await prisma.lead.create({
        data: {
          tenantId: tenant.id,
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
          unsubscribedAt: item.unsubscribed ? new Date(createdAt.getTime() + 30 * 3600 * 1000) : null,
          utmSource: "demo_seed",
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
        unsubscribeUrl: `${appUrl}/api/unsubscribe?token=${unsubToken}`,
        adminLeadUrl: `${appUrl}/admin/leads/${lead.id}`,
      };

      const confirm = renderCustomerConfirmationEmail(brand, leadCtx);
      const owner = renderOwnerNotificationEmail(brand, leadCtx);

      await prisma.emailLog.createMany({
        data: [
          {
            tenantId: tenant.id,
            leadId: lead.id,
            emailType: "customer_confirmation",
            category: "transactional",
            recipient: lead.email,
            subject: confirm.subject,
            htmlBody: confirm.html,
            providerMessageId: `sim_seed_confirm_${lead.id}`,
            idempotencyKey: `confirm:${tenant.id}:${lead.id}`,
            status: "simulated_sent",
            sentAt: new Date(createdAt.getTime() + 5000),
          },
          {
            tenantId: tenant.id,
            leadId: lead.id,
            emailType: "owner_notification",
            category: "transactional",
            recipient: tenant.ownerEmail,
            subject: owner.subject,
            htmlBody: owner.html,
            providerMessageId: `sim_seed_owner_${lead.id}`,
            idempotencyKey: `owner_notify:${tenant.id}:${lead.id}`,
            status: "simulated_sent",
            sentAt: new Date(createdAt.getTime() + 6000),
          },
        ],
      });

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

        const followUp = await prisma.scheduledFollowUp.create({
          data: {
            tenantId: tenant.id,
            leadId: lead.id,
            sequenceDay: day,
            scheduledAt: schedAt,
            status,
            attempts: status === "sent" ? 1 : 0,
            sentAt,
            errorMessage,
            idempotencyKey: buildFollowUpIdempotencyKey(tenant.id, lead.id, day),
          },
        });

        if (day === 1 && item.day1Sent) {
          const day1Email = renderFollowUpDay1Email(brand, leadCtx);
          await prisma.emailLog.create({
            data: {
              tenantId: tenant.id,
              leadId: lead.id,
              scheduledFollowUpId: followUp.id,
              emailType: "follow_up_day_1",
              category: "marketing",
              recipient: lead.email,
              subject: day1Email.subject,
              htmlBody: day1Email.html,
              providerMessageId: `sim_seed_day1_${lead.id}`,
              idempotencyKey: followUp.idempotencyKey,
              status: "simulated_sent",
              sentAt: schedAt,
            },
          });
        }
      }

      if (item.bookingStatus === "booked") {
        await prisma.booking.create({
          data: {
            tenantId: tenant.id,
            leadId: lead.id,
            provider: "cal_com",
            externalBookingId: `cal_demo_${lead.id}`,
            status: "booked",
            bookedAt: new Date(createdAt.getTime() + 28 * 3600 * 1000),
            notes: "[DEMO] Design consultation confirmed via Cal.com.",
          },
        });
      }

      await prisma.activityLog.create({
        data: {
          tenantId: tenant.id,
          leadId: lead.id,
          action: "demo_seed_created",
          description: `[DEMO] Fictional homeowner lead seeded (${item.bookingStatus} / ${item.followUpStatus}).`,
        },
      });
    }
  }

  console.log(`Seed complete: tenant=${tenant.slug} admin=${adminEmail}`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
