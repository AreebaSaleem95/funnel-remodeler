import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../lib/auth/session";
import { isPlaceholderValue } from "../lib/config";
import {
  DEFAULT_DEMO_SHEET_NAME,
  DEFAULT_DEMO_SPREADSHEET_ID,
  DEFAULT_DEMO_WEBHOOK_SECRET,
  DEFAULT_DEMO_WEBHOOK_URL,
} from "../lib/demo/demo-integrations";
import { resetAndSeedDemoTenant } from "../lib/demo/seed-demo";

const prisma = new PrismaClient();

async function main() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "").trim().toLowerCase();
  const adminPassword = (process.env.SEED_ADMIN_PASSWORD || "").trim();
  const forceReset = process.argv.includes("--reset");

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

  const configuredSheetId =
    (process.env.OAKLINE_DEMO_SPREADSHEET_ID || "").trim() || DEFAULT_DEMO_SPREADSHEET_ID;
  const configuredSheetName =
    (process.env.OAKLINE_DEMO_SHEET_NAME || "").trim() || DEFAULT_DEMO_SHEET_NAME;
  const configuredWebhookUrl =
    (process.env.OAKLINE_DEMO_WEBHOOK_URL || "").trim() || DEFAULT_DEMO_WEBHOOK_URL;
  const configuredWebhookSecret =
    (process.env.OAKLINE_DEMO_WEBHOOK_SECRET || "").trim() || DEFAULT_DEMO_WEBHOOK_SECRET;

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
      followUpEmailsEnabled: true,
      googleSheetsEnabled: true,
      googleSpreadsheetId: configuredSheetId,
      googleSheetName: configuredSheetName,
      webhookEnabled: true,
      webhookUrl: configuredWebhookUrl,
      webhookSecret: configuredWebhookSecret,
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
      followUpEmailsEnabled: true,
      googleSheetsEnabled: true,
      googleSpreadsheetId: configuredSheetId,
      googleSheetName: configuredSheetName,
      webhookEnabled: true,
      webhookUrl: configuredWebhookUrl,
      webhookSecret: configuredWebhookSecret,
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

  const existingCount = await prisma.lead.count({ where: { tenantId: tenant.id } });
  if (existingCount === 0 || forceReset) {
    const stats = await resetAndSeedDemoTenant({ db: prisma, tenant });
    console.log(
      `Seeded demo dataset: leads=${stats.leadsCreated}, demoSheetRows=${stats.sheetRowsCreated}, demoWebhooks=${stats.webhookEventsCreated}`,
    );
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
