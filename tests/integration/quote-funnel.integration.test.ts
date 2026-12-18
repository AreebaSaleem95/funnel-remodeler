import { PrismaClient, type Tenant } from "@prisma/client";
import { createSessionToken, hashPassword, verifyPassword, verifySessionToken } from "@/lib/auth/session";
import { processUnsubscribeToken, updateLeadBookingStatus } from "@/lib/booking";
import { createQuoteLead } from "@/lib/leads";
import {
  markLeadAsContacted,
  processUncontactedOwnerReminders,
} from "@/lib/notifications/owner-alerts";
import type { EmailSendPayload, EmailTransport } from "@/lib/resend";
import { processDueFollowUps } from "@/lib/scheduler/follow-up-scheduler";
import { processDueVisitReminders } from "@/lib/scheduler/visit-reminders";

const testDbUrl =
  process.env.TEST_DATABASE_URL ||
  "postgresql://oakline_admin@127.0.0.1:5434/oakline_quote_funnel_test_db";

const testDb = new PrismaClient({
  datasources: { db: { url: testDbUrl } },
});

function createMockTransport(options?: { failCount?: number }) {
  const sent: EmailSendPayload[] = [];
  let remainingFailures = options?.failCount ?? 0;

  const transport: EmailTransport = async (payload) => {
    if (remainingFailures > 0) {
      remainingFailures -= 1;
      return {
        success: false,
        simulated: false,
        messageId: null,
        errorMessage: "Simulated temporary Resend 503 outage",
      };
    }
    sent.push(payload);
    return {
      success: true,
      simulated: false,
      messageId: `re_mock_${sent.length}`,
    };
  };

  return { sent, transport };
}

describe("Quote Funnel PostgreSQL Integration Tests (TESTS 2–12)", () => {
  let oaklineTenant: Tenant;
  let summitTenant: Tenant;

  beforeAll(async () => {
    await testDb.$connect();
  });

  afterAll(async () => {
    await testDb.$disconnect();
  });

  beforeEach(async () => {
    // Clean isolated test database between test cases
    await testDb.visitReminder.deleteMany();
    await testDb.integrationDelivery.deleteMany();
    await testDb.activityLog.deleteMany();
    await testDb.booking.deleteMany();
    await testDb.emailLog.deleteMany();
    await testDb.scheduledFollowUp.deleteMany();
    await testDb.lead.deleteMany();
    await testDb.adminUser.deleteMany();
    await testDb.tenant.deleteMany();

    oaklineTenant = await testDb.tenant.create({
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
      },
    });

    summitTenant = await testDb.tenant.create({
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
      },
    });
  });

  it("TEST 2, 3 & 4: saves lead, schedules Day 1/3/7, and sends confirmation + owner notification", async () => {
    const { sent, transport } = createMockTransport();
    const t0 = new Date("2026-12-14T15:00:00.000Z");

    const result = await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      now: t0,
      input: {
        fullName: "Sarah Jenkins",
        email: "sarah.jenkins@example.com",
        phone: "512-555-0133",
        zipCode: "78704",
        projectType: "kitchen",
        propertyType: "single_family",
        budget: "$30,000–$50,000",
        projectTimeline: "1_3_months",
        projectDescription: "Full kitchen renovation with white oak island and quartz counters.",
        emailConsent: true,
        companyWebsite: "",
        utmSource: "google",
        utmMedium: "cpc",
        utmCampaign: "kitchen-austin",
      },
    });

    expect(result.duplicate).toBe(false);
    expect(result.scheduledFollowUps).toHaveLength(3);
    expect(result.scheduledFollowUps.map((f) => f.sequenceDay)).toEqual([1, 3, 7]);
    expect(result.scheduledFollowUps[0].scheduledAt.toISOString()).toBe("2026-12-15T15:00:00.000Z");
    expect(result.scheduledFollowUps[1].scheduledAt.toISOString()).toBe("2026-12-17T15:00:00.000Z");
    expect(result.scheduledFollowUps[2].scheduledAt.toISOString()).toBe("2026-12-21T15:00:00.000Z");

    // Customer welcome email + owner alert both sent at intake
    expect(sent).toHaveLength(2);
    expect(sent[0].to).toBe("sarah.jenkins@example.com");
    expect(sent[0].subject).toBe("Your free design visit request – Oakline Kitchen & Bath");
    expect(sent[0].from).toBe("Oakline Kitchen & Bath <demo@etalogics.com>");
    expect(sent[1].to).toBe(oaklineTenant.ownerEmail);
    expect(sent[1].subject).toBe(
      "New lead: Kitchen, $30,000–$50,000, 78704, Start: Within 3 months",
    );

    const emailLogs = await testDb.emailLog.findMany({
      where: { leadId: result.lead.id },
      orderBy: { createdAt: "asc" },
    });
    expect(emailLogs).toHaveLength(2);
    expect(emailLogs.map((l) => l.emailType)).toEqual([
      "customer_confirmation",
      "owner_notification",
    ]);

    // Duplicate submission within 10 min returns existing lead without resending
    const dup = await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      now: new Date(t0.getTime() + 60_000),
      input: {
        fullName: "Sarah Jenkins",
        email: "sarah.jenkins@example.com",
        phone: "512-555-0133",
        zipCode: "78704",
        projectType: "kitchen",
        propertyType: "single_family",
        budget: "$30,000–$50,000",
        projectTimeline: "1_3_months",
        projectDescription: "Full kitchen renovation with white oak island and quartz counters.",
        emailConsent: true,
        companyWebsite: "",
      },
    });
    expect(dup.duplicate).toBe(true);
    expect(dup.lead.id).toBe(result.lead.id);
    expect(sent).toHaveLength(2);
  });

  it("TEST 5, 6, 7 & 9: sends Day 1, Day 3, and Day 7 follow-ups once each with zero duplicates on re-runs", async () => {
    const { sent, transport } = createMockTransport();
    const t0 = new Date("2026-12-14T15:00:00.000Z");

    const { lead } = await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      now: t0,
      input: {
        fullName: "Daniel Brooks",
        email: "daniel.brooks@example.com",
        phone: "5125550155",
        zipCode: "78731",
        projectType: "bathroom",
        propertyType: "single_family",
        budget: "$15,000–$30,000",
        projectTimeline: "immediately",
        projectDescription: "Master shower remodel with frameless glass and porcelain tile.",
        emailConsent: true,
        companyWebsite: "",
      },
    });
    expect(sent).toHaveLength(2); // customer confirm + owner notify

    // Before Day 1 (+12h): nothing due
    const earlyRun = await processDueFollowUps({
      db: testDb,
      transport,
      now: new Date(t0.getTime() + 12 * 3600 * 1000),
    });
    expect(earlyRun.sent).toBe(0);

    // TEST 5 & TEST 9: Day 1 due (+24h) — run concurrently TWICE, only ONE email sent
    const day1Due = new Date(t0.getTime() + 24 * 3600 * 1000);
    const [run1a, run1b] = await Promise.all([
      processDueFollowUps({ db: testDb, transport, now: day1Due }),
      processDueFollowUps({ db: testDb, transport, now: day1Due }),
    ]);
    expect(run1a.sent + run1b.sent).toBe(1);
    expect(sent).toHaveLength(3);
    expect(sent[2].subject).toBe("Following Up on Your Remodeling Project");

    // Second sequential run at Day 1 due -> still 0 sent
    const run1c = await processDueFollowUps({ db: testDb, transport, now: day1Due });
    expect(run1c.sent).toBe(0);
    expect(sent).toHaveLength(3);

    // TEST 6: Day 3 due (+72h)
    const day3Due = new Date(t0.getTime() + 72 * 3600 * 1000);
    const run3 = await processDueFollowUps({ db: testDb, transport, now: day3Due });
    expect(run3.sent).toBe(1);
    expect(sent).toHaveLength(4);
    expect(sent[3].subject).toBe("Let's Plan Your Kitchen or Bathroom Renovation");

    // TEST 7: Day 7 due (+168h)
    const day7Due = new Date(t0.getTime() + 168 * 3600 * 1000);
    const run7 = await processDueFollowUps({ db: testDb, transport, now: day7Due });
    expect(run7.sent).toBe(1);
    expect(sent).toHaveLength(5);
    expect(sent[4].subject).toBe("Still Considering Your Remodeling Project?");

    const finalLead = await testDb.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(finalLead.followUpStatus).toBe("completed");
  });

  it("TEST 8: booking before Day 3 immediately cancels remaining follow-ups and ignores duplicate webhooks", async () => {
    const { sent, transport } = createMockTransport();
    const t0 = new Date("2026-12-14T15:00:00.000Z");

    const { lead } = await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      now: t0,
      input: {
        fullName: "Megan Patel",
        email: "megan.patel@example.com",
        phone: "5125550177",
        zipCode: "78702",
        projectType: "both",
        propertyType: "townhouse",
        budget: "$50,000+",
        projectTimeline: "1_3_months",
        projectDescription: "Kitchen island expansion and upstairs guest bathroom remodel.",
        emailConsent: true,
        companyWebsite: "",
      },
    });

    // Day 1 sends
    const day1 = await processDueFollowUps({
      db: testDb,
      transport,
      now: new Date(t0.getTime() + 24 * 3600 * 1000),
    });
    expect(day1.sent).toBe(1);
    expect(sent).toHaveLength(3); // customer confirm + owner alert + Day 1

    // Homeowner books free in-home design visit at +36h for visit at +84h (48h later)
    const bookedAt = new Date(t0.getTime() + 36 * 3600 * 1000);
    const visitTime = new Date(t0.getTime() + 84 * 3600 * 1000);
    const booked = await updateLeadBookingStatus({
      db: testDb,
      transport,
      tenantId: oaklineTenant.id,
      leadId: lead.id,
      bookingStatus: "booked",
      provider: "cal_com",
      externalBookingId: "cal_evt_unique_99",
      visitScheduledAt: visitTime,
      now: bookedAt,
    });
    expect(booked?.suppressedCount).toBe(2); // Day 3 & Day 7 cancelled
    expect(booked?.duplicateWebhook).toBe(false);
    expect(booked?.visitConfirmationEmail?.success).toBe(true);
    expect(booked?.visitReminders).toHaveLength(2);
    expect(sent).toHaveLength(4); // customer confirm + owner alert + Day 1 + visit_confirmation

    // Duplicate webhook replay is safely ignored
    const replay = await updateLeadBookingStatus({
      db: testDb,
      transport,
      tenantId: oaklineTenant.id,
      leadId: lead.id,
      bookingStatus: "booked",
      provider: "cal_com",
      externalBookingId: "cal_evt_unique_99",
      visitScheduledAt: visitTime,
      now: bookedAt,
    });
    expect(replay?.duplicateWebhook).toBe(true);
    expect(sent).toHaveLength(4);

    // 24-hour email visit reminder dispatches at visitTime - 24h
    const rem24 = await processDueVisitReminders({
      db: testDb,
      transport,
      now: new Date(visitTime.getTime() - 24 * 3600 * 1000),
    });
    expect(rem24.sent).toBe(1);
    expect(sent).toHaveLength(5);
    expect(sent[4].subject).toContain("Reminder: Your Free In-Home Design Visit Tomorrow");

    // 2-hour email visit reminder dispatches at visitTime - 2h
    const rem2 = await processDueVisitReminders({
      db: testDb,
      transport,
      now: new Date(visitTime.getTime() - 2 * 3600 * 1000),
    });
    expect(rem2.sent).toBe(1);
    expect(sent).toHaveLength(6);
    expect(sent[5].subject).toContain("See You in 2 Hours");

    // Advance to Day 7 (+168h): zero further pre-booking follow-ups sent
    const later = await processDueFollowUps({
      db: testDb,
      transport,
      now: new Date(t0.getTime() + 168 * 3600 * 1000),
    });
    expect(later.sent).toBe(0);
    expect(sent).toHaveLength(6);

    const schedules = await testDb.scheduledFollowUp.findMany({
      where: { leadId: lead.id },
      orderBy: { sequenceDay: "asc" },
    });
    expect(schedules.map((s) => s.status)).toEqual(["sent", "cancelled", "cancelled"]);
  });

  it("TEST 10: unsubscribing suppresses all future marketing follow-ups", async () => {
    const { sent, transport } = createMockTransport();
    const t0 = new Date("2026-12-14T15:00:00.000Z");

    const { lead } = await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      now: t0,
      input: {
        fullName: "Evan Clark",
        email: "evan.clark@example.com",
        phone: "5125550188",
        zipCode: "78745",
        projectType: "bathroom",
        propertyType: "condo",
        budget: "$5,000–$15,000",
        projectTimeline: "flexible",
        projectDescription: "Condo guest bathroom vanity, mirror, and tile update.",
        emailConsent: true,
        companyWebsite: "",
      },
    });

    const unsub = await processUnsubscribeToken(lead.unsubscribeToken, testDb);
    expect(unsub?.suppressedCount).toBe(3);

    const run = await processDueFollowUps({
      db: testDb,
      transport,
      now: new Date(t0.getTime() + 168 * 3600 * 1000),
    });
    expect(run.sent).toBe(0);
    expect(sent).toHaveLength(2); // customer confirm + owner notify at intake
  });

  it("TEST 11: temporary SMTP/provider failure preserves saved lead, logs error, and retries safely", async () => {
    // First 3 email calls fail (customer confirm, owner notify, and Day 1 attempt #1), 4th succeeds!
    const { sent, transport } = createMockTransport({ failCount: 3 });
    const t0 = new Date("2026-12-14T15:00:00.000Z");

    const result = await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      now: t0,
      input: {
        fullName: "Nora Lin",
        email: "nora.lin@example.com",
        phone: "5125550191",
        zipCode: "78704",
        projectType: "kitchen",
        propertyType: "single_family",
        budget: "$30,000–$50,000",
        projectTimeline: "3_6_months",
        projectDescription: "Full kitchen cabinets, quartz counters, and range hood installation.",
        emailConsent: true,
        companyWebsite: "",
      },
    });

    // Lead MUST still be saved in PostgreSQL despite SMTP/email outage
    const savedLead = await testDb.lead.findUnique({ where: { id: result.lead.id } });
    expect(savedLead).not.toBeNull();
    expect(result.customerEmail?.success).toBe(false);
    expect(result.ownerEmail?.success).toBe(false);

    // Day 1 attempt #1 fails transiently -> re-queued with 15 min backoff
    const day1At24h = new Date(t0.getTime() + 24 * 3600 * 1000);
    const attempt1 = await processDueFollowUps({ db: testDb, transport, now: day1At24h });
    expect(attempt1.retried).toBe(1);
    expect(attempt1.sent).toBe(0);

    // Day 1 attempt #2 after 15 min backoff succeeds
    const day1Retry = new Date(day1At24h.getTime() + 16 * 60 * 1000);
    const attempt2 = await processDueFollowUps({ db: testDb, transport, now: day1Retry });
    expect(attempt2.sent).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toBe("Following Up on Your Remodeling Project");

    const failedLogs = await testDb.emailLog.count({
      where: { leadId: result.lead.id, status: "failed" },
    });
    expect(failedLogs).toBe(3);
  });

  it("TEST 12: enforces strict multi-tenant isolation between Oakline and Summit", async () => {
    const { transport } = createMockTransport();
    const oaklineLead = await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      input: {
        fullName: "Oakline Homeowner",
        email: "oakline.owner@example.com",
        phone: "5125550101",
        zipCode: "78704",
        projectType: "kitchen",
        propertyType: "single_family",
        budget: "$30,000–$50,000",
        projectTimeline: "1_3_months",
        projectDescription: "Oakline private kitchen project scope details.",
        emailConsent: true,
        companyWebsite: "",
      },
    });

    await createQuoteLead({
      db: testDb,
      transport,
      tenant: summitTenant,
      input: {
        fullName: "Summit Homeowner",
        email: "summit.owner@example.com",
        phone: "3035550102",
        zipCode: "80202",
        projectType: "bathroom",
        propertyType: "condo",
        budget: "$15,000–$30,000",
        projectTimeline: "flexible",
        projectDescription: "Summit private bathroom remodeling scope details.",
        emailConsent: true,
        companyWebsite: "",
      },
    });

    // Tenant-scoped query returns ONLY Summit leads for Summit tenant
    const summitLeads = await testDb.lead.findMany({ where: { tenantId: summitTenant.id } });
    expect(summitLeads).toHaveLength(1);
    expect(summitLeads[0].fullName).toBe("Summit Homeowner");

    // Cross-tenant booking mutation attempt from Summit on Oakline's lead returns null (denied)
    const crossTenantBooking = await updateLeadBookingStatus({
      db: testDb,
      tenantId: summitTenant.id,
      leadId: oaklineLead.lead.id,
      bookingStatus: "booked",
      provider: "manual_admin",
    });
    expect(crossTenantBooking).toBeNull();

    // Oakline's lead remains untouched
    const reloadedOaklineLead = await testDb.lead.findUniqueOrThrow({
      where: { id: oaklineLead.lead.id },
    });
    expect(reloadedOaklineLead.bookingStatus).toBe("not_booked");

    // Cross-tenant externalBookingId replay is rejected without leaking across tenants
    await updateLeadBookingStatus({
      db: testDb,
      tenantId: oaklineTenant.id,
      leadId: oaklineLead.lead.id,
      bookingStatus: "booked",
      provider: "cal_com",
      externalBookingId: "cal_shared_uid_cross_tenant_test",
    });
    const summitLead = await testDb.lead.findFirstOrThrow({
      where: { tenantId: summitTenant.id },
    });
    const crossUid = await updateLeadBookingStatus({
      db: testDb,
      tenantId: summitTenant.id,
      leadId: summitLead.id,
      bookingStatus: "booked",
      provider: "cal_com",
      externalBookingId: "cal_shared_uid_cross_tenant_test",
    });
    expect(crossUid).toBeNull();
  });

  it("AUDIT: recovers stuck processing follow-up jobs safely without duplicate sends", async () => {
    const { sent, transport } = createMockTransport();
    const t0 = new Date("2026-12-14T15:00:00.000Z");

    const { lead, scheduledFollowUps } = await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      now: t0,
      input: {
        fullName: "Grace Porter",
        email: "grace.porter@example.com",
        phone: "5125550162",
        zipCode: "78704",
        projectType: "kitchen",
        propertyType: "single_family",
        budget: "$30,000–$50,000",
        projectTimeline: "1_3_months",
        projectDescription: "Stuck job recovery test for kitchen island and cabinetry.",
        emailConsent: true,
        companyWebsite: "",
      },
    });

    const day1 = scheduledFollowUps.find((s) => s.sequenceDay === 1)!;
    const day3 = scheduledFollowUps.find((s) => s.sequenceDay === 3)!;
    const staleTime = new Date(t0.getTime() + 24 * 3600 * 1000);

    // Case A: Day 1 crashed AFTER EmailLog was recorded as sent -> reconcile to `sent` with 0 resends
    await testDb.scheduledFollowUp.update({
      where: { id: day1.id },
      data: { status: "processing", attempts: 1, lastAttemptAt: staleTime },
    });
    await testDb.emailLog.create({
      data: {
        tenantId: oaklineTenant.id,
        leadId: lead.id,
        scheduledFollowUpId: day1.id,
        emailType: "follow_up_day_1",
        category: "marketing",
        recipient: lead.email,
        subject: "Following Up on Your Remodeling Project",
        idempotencyKey: day1.idempotencyKey,
        status: "sent",
        providerMessageId: "re_already_delivered",
        sentAt: staleTime,
      },
    });

    // Case B: Day 3 crashed with NO EmailLog (uncertain provider state) -> mark terminal `failed`, do NOT resend
    await testDb.scheduledFollowUp.update({
      where: { id: day3.id },
      data: { status: "processing", attempts: 1, lastAttemptAt: staleTime },
    });

    const sentBeforeRecovery = sent.length;
    const recoveryRun = await processDueFollowUps({
      db: testDb,
      transport,
      now: new Date(staleTime.getTime() + 20 * 60 * 1000),
    });

    expect(recoveryRun.recoveredStale).toBe(2);
    expect(sent.length).toBe(sentBeforeRecovery); // ZERO duplicate emails sent

    const reloadedDay1 = await testDb.scheduledFollowUp.findUniqueOrThrow({ where: { id: day1.id } });
    const reloadedDay3 = await testDb.scheduledFollowUp.findUniqueOrThrow({ where: { id: day3.id } });
    expect(reloadedDay1.status).toBe("sent");
    expect(reloadedDay3.status).toBe("failed");
    expect(reloadedDay3.errorMessage).toContain("not automatically resent");
  });

  it("AUDIT: honors emailConsent=false immediately at intake without scheduling marketing follow-ups", async () => {
    const { sent, transport } = createMockTransport();
    const result = await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      input: {
        fullName: "Owen Carter",
        email: "owen.carter@example.com",
        phone: "5125550149",
        zipCode: "78731",
        projectType: "bathroom",
        propertyType: "single_family",
        budget: "$15,000–$30,000",
        projectTimeline: "flexible",
        projectDescription: "Guest bath shower tile and vanity replacement without marketing emails.",
        emailConsent: false,
        companyWebsite: "",
      },
    });

    expect(result.scheduledFollowUps).toHaveLength(0);
    expect(result.lead.followUpStatus).toBe("suppressed");
    expect(result.lead.emailConsent).toBe(false);
    // Transactional customer confirmation + owner alert still execute even without marketing consent
    expect(sent).toHaveLength(2);
  });

  it("AUTH: authenticates tenant admin with PBKDF2 hash, rejects wrong password, and enforces tenant isolation", async () => {
    const oaklineAdmin = await testDb.adminUser.create({
      data: {
        tenantId: oaklineTenant.id,
        email: "admin@oaklinekitchenbath.example.com",
        name: "Oakline Admin",
        passwordHash: hashPassword("OaklineStrongPass2026!"),
        role: "owner",
        isActive: true,
      },
    });

    await testDb.adminUser.create({
      data: {
        tenantId: summitTenant.id,
        email: "admin@summitbath.example.com",
        name: "Summit Admin",
        passwordHash: hashPassword("SummitStrongPass2026!"),
        role: "owner",
        isActive: true,
      },
    });

    const found = await testDb.adminUser.findUnique({
      where: { email: "admin@oaklinekitchenbath.example.com" },
      include: {
        tenant: { select: { id: true, name: true, slug: true, isActive: true, isDemo: true } },
      },
    });

    expect(found).not.toBeNull();
    expect(found!.tenant.id).toBe(oaklineTenant.id);
    expect(found!.tenant.isActive).toBe(true);
    expect(verifyPassword("OaklineStrongPass2026!", found!.passwordHash)).toBe(true);
    expect(verifyPassword("WrongPassword123!", found!.passwordHash)).toBe(false);

    const token = createSessionToken({
      userId: found!.id,
      tenantId: found!.tenantId,
      email: found!.email,
      name: found!.name,
      role: found!.role,
    });
    const session = verifySessionToken(token);
    expect(session).not.toBeNull();
    expect(session!.tenantId).toBe(oaklineTenant.id);
    expect(session!.userId).toBe(oaklineAdmin.id);

    // Seed one lead per tenant and verify session tenantId cannot read the other tenant's leads
    const { transport } = createMockTransport();
    await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      input: {
        fullName: "Oakline Homeowner",
        email: "homeowner.oakline@example.com",
        phone: "5125550111",
        zipCode: "78701",
        projectType: "kitchen",
        propertyType: "single_family",
        budget: "$30,000–$50,000",
        projectTimeline: "1_3_months",
        projectDescription: "Kitchen island remodel.",
        emailConsent: true,
        companyWebsite: "",
      },
    });
    await createQuoteLead({
      db: testDb,
      transport,
      tenant: summitTenant,
      input: {
        fullName: "Summit Homeowner",
        email: "homeowner.summit@example.com",
        phone: "3035550122",
        zipCode: "80202",
        projectType: "bathroom",
        propertyType: "single_family",
        budget: "$15,000–$30,000",
        projectTimeline: "immediately",
        projectDescription: "Primary shower upgrade.",
        emailConsent: true,
        companyWebsite: "",
      },
    });

    const visibleLeads = await testDb.lead.findMany({
      where: { tenantId: session!.tenantId },
    });
    expect(visibleLeads).toHaveLength(1);
    expect(visibleLeads[0].email).toBe("homeowner.oakline@example.com");
  });

  it("STEPS 2, 4, 5 & 7: stores city/state/WhatsApp opt-in, gates WhatsApp welcome, marks contacted, and fires 10m owner reminder once", async () => {
    const { sent, transport } = createMockTransport();
    const t0 = new Date("2026-12-18T15:00:00.000Z");

    // Lead A: opted into WhatsApp, city=Bennett, state=CO, zip=80102, NOT contacted
    const leadA = await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      now: t0,
      input: {
        fullName: "Jordan Bennett",
        email: "jordan.bennett@example.com",
        phone: "303-555-0188",
        zipCode: "80102",
        city: "Bennett",
        state: "CO",
        projectType: "kitchen",
        propertyType: "house",
        budget: "$5,000–$15,000",
        projectTimeline: "immediately",
        projectDescription: "Cabinets and countertops refresh.",
        emailConsent: true,
        whatsappOptIn: true,
        companyWebsite: "",
      },
    });

    expect(leadA.lead.city).toBe("Bennett");
    expect(leadA.lead.state).toBe("CO");
    expect(leadA.lead.whatsappOptIn).toBe(true);
    expect(leadA.whatsappWelcome?.attempted).toBe(true);
    expect(leadA.whatsappWelcome?.templateName).toBe("oakline_design_visit_welcome");
    expect(sent[0].subject).toBe("Your free design visit request – Oakline Kitchen & Bath");
    expect(sent[1].subject).toBe(
      "New lead: Kitchen, $5,000–$15,000, Bennett CO 80102, Start: Immediately",
    );

    // Lead B: did NOT opt into WhatsApp -> WhatsApp welcome MUST NOT fire; marked contacted at +3m
    const leadB = await createQuoteLead({
      db: testDb,
      transport,
      tenant: oaklineTenant,
      now: t0,
      input: {
        fullName: "Hannah Cole",
        email: "hannah.cole@example.com",
        phone: "303-555-0199",
        zipCode: "80102",
        city: "Bennett",
        state: "CO",
        projectType: "bathroom",
        propertyType: "house",
        budget: "$15,000–$30,000",
        projectTimeline: "within_1_month",
        projectDescription: "Walk-in shower upgrade.",
        emailConsent: true,
        whatsappOptIn: false,
        companyWebsite: "",
      },
    });
    expect(leadB.lead.whatsappOptIn).toBe(false);
    expect(leadB.whatsappWelcome).toBeUndefined();

    const contacted = await markLeadAsContacted({
      db: testDb,
      tenantId: oaklineTenant.id,
      leadId: leadB.lead.id,
      now: new Date(t0.getTime() + 3 * 60 * 1000),
    });
    expect(contacted?.alreadyContacted).toBe(false);
    expect(contacted?.lead.contactedAt).not.toBeNull();

    // At +5 minutes: neither lead is past the 10-minute threshold
    const earlyReminder = await processUncontactedOwnerReminders({
      db: testDb,
      transport,
      now: new Date(t0.getTime() + 5 * 60 * 1000),
    });
    expect(earlyReminder.sent).toBe(0);

    // At +11 minutes: ONLY Lead A receives the 10-minute reminder; Lead B is suppressed because contacted
    const dueReminder = await processUncontactedOwnerReminders({
      db: testDb,
      transport,
      now: new Date(t0.getTime() + 11 * 60 * 1000),
    });
    expect(dueReminder.sent).toBe(1);
    const reminderEmail = sent[sent.length - 1];
    expect(reminderEmail.subject).toBe("Reminder: Jordan Bennett has not been contacted yet.");
    expect(reminderEmail.html).toContain('href="tel:+13035550188"');
    expect(reminderEmail.html).toContain('href="mailto:jordan.bennett%40example.com"');

    // Re-running at +20 minutes sends 0 duplicates (idempotent!)
    const replayReminder = await processUncontactedOwnerReminders({
      db: testDb,
      transport,
      now: new Date(t0.getTime() + 20 * 60 * 1000),
    });
    expect(replayReminder.sent).toBe(0);
  });
});
