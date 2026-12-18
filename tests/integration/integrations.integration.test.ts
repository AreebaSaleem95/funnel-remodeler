import { PrismaClient, type Tenant } from "@prisma/client";
import {
  DEFAULT_DEMO_SHEET_NAME,
  DEFAULT_DEMO_SPREADSHEET_ID,
  DEFAULT_DEMO_WEBHOOK_SECRET,
  DEFAULT_DEMO_WEBHOOK_URL,
  listDemoGoogleSheetRows,
  listDemoWebhookEvents,
  setDemoWebhookOutageMode,
} from "@/lib/demo/demo-integrations";
import { resetAndSeedDemoTenant } from "@/lib/demo/seed-demo";
import { processPendingDeliveries } from "@/lib/integrations/delivery-service";
import { appendLeadToGoogleSheet } from "@/lib/integrations/google-sheets";
import { deliverWebhookRequest, type OutboundLeadWebhookPayload } from "@/lib/integrations/webhook";
import { createQuoteLead } from "@/lib/leads";
import type { EmailSendPayload, EmailTransport } from "@/lib/resend";
import {
  processDueFollowUps,
  suppressTenantPendingFollowUps,
} from "@/lib/scheduler/follow-up-scheduler";

const testDbUrl =
  process.env.TEST_DATABASE_URL ||
  "postgresql://oakline_admin@127.0.0.1:5434/oakline_quote_funnel_test_db";

const testDb = new PrismaClient({
  datasources: { db: { url: testDbUrl } },
});

function createMockEmailTransport() {
  const sent: EmailSendPayload[] = [];
  const transport: EmailTransport = async (payload) => {
    sent.push(payload);
    return {
      success: true,
      simulated: false,
      messageId: `re_int_${sent.length}`,
    };
  };
  return { sent, transport };
}

function makeQuoteInput(overrides?: Partial<Parameters<typeof createQuoteLead>[0]["input"]>) {
  return {
    fullName: "Rachel Bennett",
    email: `rachel.${Math.random().toString(36).slice(2, 8)}@example.com`,
    phone: "(512) 555-0190",
    zipCode: "78704",
    projectType: "kitchen" as const,
    propertyType: "single_family" as const,
    budget: "$30,000–$50,000" as const,
    projectTimeline: "1_3_months" as const,
    projectDescription: "Custom shaker cabinets, island extension, and quartz countertops.",
    emailConsent: true,
    companyWebsite: "",
    utmSource: "google",
    utmMedium: "cpc",
    utmCampaign: "austin-kitchens",
    ...overrides,
  };
}

describe("Integrations & Follow-Up Toggle PostgreSQL Integration Tests", () => {
  let oakline: Tenant;
  let summit: Tenant;

  beforeAll(async () => {
    await testDb.$connect();
  });

  afterAll(async () => {
    await testDb.$disconnect();
  });

  beforeEach(async () => {
    await testDb.visitReminder.deleteMany();
    await testDb.integrationDelivery.deleteMany();
    await testDb.activityLog.deleteMany();
    await testDb.booking.deleteMany();
    await testDb.emailLog.deleteMany();
    await testDb.scheduledFollowUp.deleteMany();
    await testDb.lead.deleteMany();
    await testDb.adminUser.deleteMany();
    await testDb.tenant.deleteMany();

    oakline = await testDb.tenant.create({
      data: {
        name: "Oakline Kitchen & Bath",
        slug: "oakline-kitchen-bath",
        ownerEmail: "owner@oaklinekitchenbath.example.com",
        bookingUrl: "https://cal.com/oakline-kitchen-bath/design-consultation",
        senderEmail: "Oakline Kitchen & Bath <quotes@oaklinekitchenbath.example.com>",
        phone: "(512) 555-0194",
        serviceArea: "Austin, TX",
        isDemo: true,
        isActive: true,
        followUpEmailsEnabled: true,
        googleSheetsEnabled: true,
        googleSpreadsheetId: "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms",
        googleSheetName: "Leads",
        webhookEnabled: true,
        webhookUrl: "https://hooks.zapier.com/hooks/catch/112233/oakline/",
        webhookSecret: "whsec_oakline_test_secret",
      },
    });

    summit = await testDb.tenant.create({
      data: {
        name: "Summit Bath Studio",
        slug: "summit-bath-studio",
        ownerEmail: "owner@summitbath.example.com",
        bookingUrl: "https://cal.com/summit-bath/consult",
        senderEmail: "Summit Bath Studio <quotes@summitbath.example.com>",
        phone: "(303) 555-0144",
        serviceArea: "Denver, CO",
        isDemo: true,
        isActive: true,
        followUpEmailsEnabled: true,
        googleSheetsEnabled: false,
        webhookEnabled: false,
      },
    });
  });

  it("saves lead in PostgreSQL, exports to Google Sheets without duplicates on retry, and delivers signed webhook", async () => {
    const { sent, transport } = createMockEmailTransport();
    const sheetRows: string[][] = [];
    const webhookReceived: Array<{
      url: string;
      headers: Record<string, string>;
      payload: OutboundLeadWebhookPayload;
    }> = [];

    const mockSheetsFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "GET" && url.includes("/values/")) {
        return new Response(JSON.stringify({ values: sheetRows.map((r) => [r[0]]) }), {
          status: 200,
        });
      }
      if (init?.method === "POST" && url.includes(":append")) {
        const body = JSON.parse(String(init.body)) as { values: string[][] };
        const startRow = sheetRows.length + 1;
        sheetRows.push(...body.values);
        return new Response(
          JSON.stringify({ updates: { updatedRange: `Leads!A${startRow}:K${sheetRows.length}` } }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const mockWebhookFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      webhookReceived.push({
        url: String(input),
        headers: (init?.headers ?? {}) as Record<string, string>,
        payload: JSON.parse(String(init?.body ?? "{}")),
      });
      return new Response(JSON.stringify({ id: "zap_001", status: "success" }), { status: 200 });
    }) as typeof fetch;

    const t0 = new Date("2026-12-15T15:00:00.000Z");
    const result = await createQuoteLead({
      db: testDb,
      tenant: oakline,
      now: t0,
      input: makeQuoteInput({ fullName: "Claire Morales", email: "claire.morales@example.com" }),
      executors: {
        emailTransport: transport,
        sheetsAppender: ({ lead, spreadsheetId, sheetName }) =>
          appendLeadToGoogleSheet({
            lead,
            spreadsheetId,
            sheetName,
            fetchImpl: mockSheetsFetch,
            accessTokenOverride: "mock_token",
          }),
        webhookSender: ({ webhookUrl, webhookSecret, payload }) =>
          deliverWebhookRequest({
            webhookUrl,
            webhookSecret,
            payload,
            fetchImpl: mockWebhookFetch,
            skipDnsLookup: true,
          }),
      },
    });

    // 1. Lead saved in PostgreSQL
    const persisted = await testDb.lead.findUniqueOrThrow({ where: { id: result.lead.id } });
    expect(persisted.fullName).toBe("Claire Morales");

    // 2. All 3 destinations succeeded (owner_email, google_sheets, webhook)
    expect(result.deliveries).toHaveLength(3);
    const byDest = Object.fromEntries(result.deliveries.map((d) => [d.destinationType, d]));
    expect(byDest.owner_email.status).toBe("success");
    expect(byDest.google_sheets.status).toBe("success");
    expect(byDest.google_sheets.externalReference).toBe("Leads!A1:K2");
    expect(byDest.webhook.status).toBe("success");
    expect(byDest.webhook.httpStatus).toBe(200);

    // 3. Google Sheet received header + 1 lead row
    expect(sheetRows).toHaveLength(2);
    expect(sheetRows[1][0]).toBe(result.lead.id);
    expect(sheetRows[1][2]).toBe("Claire Morales");

    // 4. Webhook received structured payload with signature + idempotency key
    expect(webhookReceived).toHaveLength(1);
    expect(webhookReceived[0].payload.leadId).toBe(result.lead.id);
    expect(webhookReceived[0].payload.customer.email).toBe("claire.morales@example.com");
    expect(webhookReceived[0].headers["X-Oakline-Signature-256"]).toMatch(/^sha256=[a-f0-9]{64}$/);
    expect(webhookReceived[0].headers["X-Oakline-Idempotency-Key"]).toBe(
      byDest.webhook.idempotencyKey,
    );

    // 5. Customer confirmation + owner notification emails both sent
    expect(sent).toHaveLength(2);
    expect(sent[0].to).toBe("claire.morales@example.com");
    expect(sent[1].to).toBe(oakline.ownerEmail);

    // 6. Force a manual retry on Google Sheets delivery -> idempotency prevents duplicate row!
    await testDb.integrationDelivery.update({
      where: { id: byDest.google_sheets.id },
      data: { status: "pending", nextRetryAt: t0 },
    });
    const retryRun = await processPendingDeliveries({
      db: testDb,
      tenantId: oakline.id,
      deliveryId: byDest.google_sheets.id,
      now: new Date(t0.getTime() + 60_000),
      executors: {
        emailTransport: transport,
        sheetsAppender: ({ lead, spreadsheetId, sheetName }) =>
          appendLeadToGoogleSheet({
            lead,
            spreadsheetId,
            sheetName,
            fetchImpl: mockSheetsFetch,
            accessTokenOverride: "mock_token",
          }),
      },
    });
    expect(retryRun.succeeded).toBe(1);
    expect(sheetRows).toHaveLength(2); // Still exactly header + 1 row!
  });

  it("logs failures, alerts Eta Logics, preserves lead + owner email alert, and recovers on retry when Sheets & Webhook fail", async () => {
    const { sent, transport } = createMockEmailTransport();
    let sheetsAttempts = 0;
    let webhookAttempts = 0;

    const executors = {
      emailTransport: transport,
      sheetsAppender: async () => {
        sheetsAttempts += 1;
        if (sheetsAttempts === 1) {
          return {
            success: false,
            duplicateSkipped: false,
            httpStatus: 503,
            errorMessage: "Google Sheets 503 service unavailable",
          };
        }
        return {
          success: true,
          duplicateSkipped: false,
          httpStatus: 200,
          externalReference: "Leads!A2:K2",
        };
      },
      webhookSender: async () => {
        webhookAttempts += 1;
        if (webhookAttempts === 1) {
          return {
            success: false,
            httpStatus: 500,
            responseSnippet: "Internal Server Error",
            errorMessage: "Webhook endpoint returned HTTP 500.",
          };
        }
        return {
          success: true,
          httpStatus: 200,
          responseSnippet: '{"ok":true}',
        };
      },
    };

    const t0 = new Date("2026-12-15T15:00:00.000Z");
    const result = await createQuoteLead({
      db: testDb,
      tenant: oakline,
      now: t0,
      input: makeQuoteInput({ fullName: "David Kim", email: "david.kim@example.com" }),
      executors,
    });

    // Lead MUST remain safely stored in PostgreSQL
    const savedLead = await testDb.lead.findUnique({ where: { id: result.lead.id } });
    expect(savedLead).not.toBeNull();

    const byDest = Object.fromEntries(result.deliveries.map((d) => [d.destinationType, d]));

    // Client owner_email alert MUST succeed independently despite Sheets & Webhook failing
    expect(byDest.owner_email.status).toBe("success");
    expect(result.ownerEmail?.success).toBe(true);

    // Sheets & Webhook are queued for retry with error details logged
    expect(byDest.google_sheets.status).toBe("pending");
    expect(byDest.google_sheets.attempts).toBe(1);
    expect(byDest.google_sheets.errorMessage).toContain("503");
    expect(byDest.google_sheets.nextRetryAt).not.toBeNull();

    expect(byDest.webhook.status).toBe("pending");
    expect(byDest.webhook.attempts).toBe(1);
    expect(byDest.webhook.httpStatus).toBe(500);
    expect(byDest.webhook.nextRetryAt).not.toBeNull();

    // Internal Eta Logics failure alert emails were triggered for both failing integrations
    const internalAlerts = sent.filter((m) => m.subject.startsWith("[Eta Logics Alert]"));
    expect(internalAlerts).toHaveLength(2);
    expect(internalAlerts.some((m) => m.subject.includes("google_sheets"))).toBe(true);
    expect(internalAlerts.some((m) => m.subject.includes("webhook"))).toBe(true);

    // Retry after backoff window (+10 min) succeeds cleanly for both
    const retryBatch = await processPendingDeliveries({
      db: testDb,
      tenantId: oakline.id,
      now: new Date(t0.getTime() + 10 * 60 * 1000),
      executors,
    });
    expect(retryBatch.succeeded).toBe(2);
    expect(retryBatch.failed).toBe(0);

    const refreshed = await testDb.integrationDelivery.findMany({
      where: { leadId: result.lead.id },
    });
    expect(refreshed.every((d) => d.status === "success")).toBe(true);
  });

  it("enforces per-tenant Follow-Up Emails ON/OFF toggle without resurrecting suppressed leads or breaking owner alerts", async () => {
    const { sent, transport } = createMockEmailTransport();
    const t0 = new Date("2026-12-15T15:00:00.000Z");

    // 1. Toggle ON: Lead A gets Day 1/3/7 scheduled
    const leadA = await createQuoteLead({
      db: testDb,
      tenant: oakline,
      now: t0,
      input: makeQuoteInput({ fullName: "Lead A", email: "leada@example.com" }),
      executors: {
        emailTransport: transport,
        sheetsAppender: async () => ({ success: true, duplicateSkipped: false }),
        webhookSender: async () => ({ success: true, httpStatus: 200 }),
      },
    });
    expect(leadA.scheduledFollowUps).toHaveLength(3);

    // 2. Switch Oakline follow-up toggle OFF and suppress pending follow-ups (Summit remains ON!)
    const updatedOaklineOff = await testDb.tenant.update({
      where: { id: oakline.id },
      data: { followUpEmailsEnabled: false },
    });
    const suppressedCount = await suppressTenantPendingFollowUps({
      db: testDb,
      tenantId: oakline.id,
    });
    expect(suppressedCount).toBe(3);

    // Verify Lead A's 3 follow-ups are now suppressed
    const leadAFollowUps = await testDb.scheduledFollowUp.findMany({
      where: { leadId: leadA.lead.id },
    });
    expect(leadAFollowUps.every((f) => f.status === "suppressed")).toBe(true);

    // 3. While OFF, submit Lead B -> ZERO marketing follow-ups scheduled, but confirmation + owner email STILL send
    const sentBeforeLeadB = sent.length;
    const leadB = await createQuoteLead({
      db: testDb,
      tenant: updatedOaklineOff,
      now: new Date(t0.getTime() + 60_000),
      input: makeQuoteInput({ fullName: "Lead B", email: "leadb@example.com" }),
      executors: {
        emailTransport: transport,
        sheetsAppender: async () => ({ success: true, duplicateSkipped: false }),
        webhookSender: async () => ({ success: true, httpStatus: 200 }),
      },
    });
    expect(leadB.scheduledFollowUps).toHaveLength(0);
    expect(leadB.lead.followUpStatus).toBe("suppressed");
    expect(sent.length - sentBeforeLeadB).toBe(2); // transactional customer confirm + owner alert still execute

    // 4. Summit (other tenant) is completely unaffected by Oakline turning OFF
    const summitLead = await createQuoteLead({
      db: testDb,
      tenant: summit,
      now: t0,
      input: makeQuoteInput({ fullName: "Summit Homeowner", email: "summit@example.com" }),
      executors: { emailTransport: transport },
    });
    expect(summitLead.scheduledFollowUps).toHaveLength(3);

    // 5. Switch Oakline back ON -> Lead A & Lead B remain suppressed; only new Lead C gets Day 1/3/7
    const updatedOaklineOn = await testDb.tenant.update({
      where: { id: oakline.id },
      data: { followUpEmailsEnabled: true },
    });
    const leadC = await createQuoteLead({
      db: testDb,
      tenant: updatedOaklineOn,
      now: new Date(t0.getTime() + 120_000),
      input: makeQuoteInput({ fullName: "Lead C", email: "leadc@example.com" }),
      executors: {
        emailTransport: transport,
        sheetsAppender: async () => ({ success: true, duplicateSkipped: false }),
        webhookSender: async () => ({ success: true, httpStatus: 200 }),
      },
    });
    expect(leadC.scheduledFollowUps).toHaveLength(3);

    // Advance 48h -> Day 1 runs for Lead C and Summit ONLY (never for suppressed Lead A or Lead B)
    const run48h = await processDueFollowUps({
      db: testDb,
      transport,
      now: new Date(t0.getTime() + 48 * 3600 * 1000),
    });
    expect(run48h.sent).toBe(2); // Lead C Day 1 + Summit Day 1

    // 6. Scheduler live re-check: if Oakline is toggled OFF directly before Day 3, scheduler suppresses Day 3 safely
    await testDb.tenant.update({
      where: { id: oakline.id },
      data: { followUpEmailsEnabled: false },
    });
    const run96h = await processDueFollowUps({
      db: testDb,
      transport,
      now: new Date(t0.getTime() + 96 * 3600 * 1000),
    });
    expect(run96h.suppressedFollowUpDisabled).toBe(1); // Oakline Lead C Day 3 suppressed
    expect(run96h.sent).toBe(1); // Summit Day 3 sent
  });

  it("enforces strict tenant isolation on delivery retry and cross-tenant delivery access", async () => {
    const { transport } = createMockEmailTransport();
    const t0 = new Date("2026-12-15T15:00:00.000Z");

    const oaklineLead = await createQuoteLead({
      db: testDb,
      tenant: oakline,
      now: t0,
      input: makeQuoteInput({ fullName: "Isolated Lead", email: "isolated@example.com" }),
      executors: {
        emailTransport: transport,
        sheetsAppender: async () => ({ success: false, duplicateSkipped: false, errorMessage: "Err" }),
        webhookSender: async () => ({ success: true, httpStatus: 200 }),
      },
    });

    const failedSheetDelivery = oaklineLead.deliveries.find(
      (d) => d.destinationType === "google_sheets",
    )!;

    // Attempting to manually retry Oakline's delivery using Summit's tenantId MUST claim 0 jobs
    const crossTenantRetry = await processPendingDeliveries({
      db: testDb,
      tenantId: summit.id,
      deliveryId: failedSheetDelivery.id,
      now: new Date(t0.getTime() + 60_000),
      executors: {
        sheetsAppender: async () => ({ success: true, duplicateSkipped: false }),
      },
    });
    expect(crossTenantRetry.claimed).toBe(0);
    expect(crossTenantRetry.succeeded).toBe(0);

    // Oakline's delivery remains untouched (still pending with 1 attempt)
    const reloaded = await testDb.integrationDelivery.findUniqueOrThrow({
      where: { id: failedSheetDelivery.id },
    });
    expect(reloaded.attempts).toBe(1);
    expect(reloaded.status).toBe("pending");
  });

  it("runs Demo APIs end-to-end (Demo Sheet dedupe, Demo Zapier HMAC + outage/retry, Demo Reset, and non-demo guard)", async () => {
    const { transport } = createMockEmailTransport();
    const demoTenant = await testDb.tenant.update({
      where: { id: oakline.id },
      data: {
        isDemo: true,
        googleSheetsEnabled: true,
        googleSpreadsheetId: DEFAULT_DEMO_SPREADSHEET_ID,
        googleSheetName: DEFAULT_DEMO_SHEET_NAME,
        webhookEnabled: true,
        webhookUrl: DEFAULT_DEMO_WEBHOOK_URL,
        webhookSecret: DEFAULT_DEMO_WEBHOOK_SECRET,
      },
    });

    // 1. Reset & seed demo tenant cleanly
    const seedStats = await resetAndSeedDemoTenant({ db: testDb, tenant: demoTenant });
    expect(seedStats.leadsCreated).toBe(6);
    expect(seedStats.sheetRowsCreated).toBe(6);
    expect(seedStats.webhookEventsCreated).toBe(6);

    // 2. Turn Demo Zapier outage ON, submit a new quote -> Sheets succeeds, Webhook fails (HTTP 503)
    await setDemoWebhookOutageMode({ db: testDb, tenantId: demoTenant.id, enabled: true });
    const t0 = new Date("2026-12-16T15:00:00.000Z");
    const created = await createQuoteLead({
      db: testDb,
      tenant: demoTenant,
      now: t0,
      transport,
      input: makeQuoteInput({ fullName: "Demo Inspector Lead", email: "inspector@example.com" }),
    });

    const byDest = Object.fromEntries(created.deliveries.map((d) => [d.destinationType, d]));
    expect(byDest.owner_email.status).toBe("success");
    expect(byDest.google_sheets.status).toBe("success");
    expect(byDest.google_sheets.externalReference).toContain("(DEMO)");
    expect(byDest.webhook.status).toBe("pending");
    expect(byDest.webhook.httpStatus).toBe(503);

    // 3. Turn outage OFF and retry -> Webhook succeeds (HTTP 200) with verified HMAC signature
    await setDemoWebhookOutageMode({ db: testDb, tenantId: demoTenant.id, enabled: false });
    const retryRes = await processPendingDeliveries({
      db: testDb,
      tenantId: demoTenant.id,
      deliveryId: byDest.webhook.id,
      now: new Date(t0.getTime() + 60_000),
      executors: { emailTransport: transport },
    });
    expect(retryRes.succeeded).toBe(1);

    const sheetRows = await listDemoGoogleSheetRows(demoTenant.id, testDb);
    expect(sheetRows).toHaveLength(7); // 6 seeded + 1 new (zero duplicates)
    const webhookEvents = await listDemoWebhookEvents(demoTenant.id, testDb);
    expect(webhookEvents[0].success).toBe(true);
    expect(webhookEvents[0].signatureVerified).toBe(true);

    // 4. Non-demo tenant MUST be rejected by resetAndSeedDemoTenant
    const prodTenant = await testDb.tenant.update({
      where: { id: summit.id },
      data: { isDemo: false },
    });
    await expect(
      resetAndSeedDemoTenant({ db: testDb, tenant: prodTenant }),
    ).rejects.toThrow("Refusing to reset a non-demo tenant.");
  });

  it("defaults newly created client tenants and their leads to isDemo=false", async () => {
    const { transport } = createMockEmailTransport();
    const newClient = await testDb.tenant.create({
      data: {
        name: "Apex Kitchen Craft",
        slug: "apex-kitchen-craft",
        ownerEmail: "owner@apexkitchencraft.example.com",
        bookingUrl: "https://cal.com/apex-kitchen/consult",
        senderEmail: "Apex Kitchen Craft <quotes@apexkitchencraft.example.com>",
      },
    });

    expect(newClient.isDemo).toBe(false);

    const created = await createQuoteLead({
      db: testDb,
      tenant: newClient,
      transport,
      input: makeQuoteInput({ fullName: "Real Client Lead", email: "real.lead@example.com" }),
    });

    expect(created.lead.isDemo).toBe(false);
    await expect(
      resetAndSeedDemoTenant({ db: testDb, tenant: newClient }),
    ).rejects.toThrow("Refusing to reset a non-demo tenant.");
  });
});
