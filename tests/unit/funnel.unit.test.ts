import crypto from "crypto";
import {
  renderCustomerConfirmationEmail,
  renderFollowUpDay1Email,
  renderFollowUpDay3Email,
  renderFollowUpDay7Email,
  renderOwnerNotificationEmail,
  renderOwnerUncontactedReminderEmail,
} from "@/emails/templates";
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth/session";
import fs from "fs";
import path from "path";
import type { PrismaClient } from "@prisma/client";
import { verifyWebhookSignature } from "@/lib/booking";
import {
  buildCalBookingUrl,
  DEFAULT_CAL_BOOKING_URL,
  resolveConsultationBookingUrl,
} from "@/lib/booking-url";
import { classifyDatabaseError } from "@/lib/db";
import { resolveTenantBySlugSafe } from "@/lib/tenant/resolver";
import {
  canSendLiveEmails,
  canSendLiveSmtp,
  formatSenderAddress,
  isSmtpConfigured,
  isValidProductionSecret,
  resolveEffectiveSender,
  resolveEmailDeliveryMode,
  validateProductionEnv,
} from "@/lib/config";
import { checkRateLimit, resetRateLimits } from "@/lib/rate-limit";
import {
  buildFollowUpIdempotencyKey,
  calculateFollowUpTimestampUtc,
  isWithinSendingWindow,
  nextPermittedSendTimeUtc,
} from "@/lib/scheduler/policy";
import { normalizeUsPhone, quoteRequestSchema } from "@/lib/validation";

describe("Quote Request Validation & Normalization", () => {
  it("accepts a valid US kitchen & bath quote request", () => {
    const result = quoteRequestSchema.safeParse({
      fullName: "Jordan Miller",
      email: "Jordan.Miller@Example.com",
      phone: "512-555-0199",
      zipCode: "78704",
      projectType: "kitchen",
      propertyType: "single_family",
      budget: "$30,000–$50,000",
      projectTimeline: "1_3_months",
      projectDescription: "Looking to remodel our 1990s kitchen with white oak cabinets and quartz island.",
      emailConsent: true,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("jordan.miller@example.com");
    }
  });

  it("rejects invalid email, phone, ZIP, and honeypot spam", () => {
    const bad = quoteRequestSchema.safeParse({
      fullName: "A",
      email: "not-an-email",
      phone: "12345",
      zipCode: "ABCDE",
      projectType: "kitchen",
      propertyType: "single_family",
      budget: "$15,000–$30,000",
      projectTimeline: "flexible",
      projectDescription: "short",
      companyWebsite: "http://spam.example.com",
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      const fields = bad.error.flatten().fieldErrors;
      expect(fields.fullName).toBeDefined();
      expect(fields.email).toBeDefined();
      expect(fields.phone).toBeDefined();
      expect(fields.zipCode).toBeDefined();
      expect(fields.companyWebsite).toBeDefined();
    }

    // Short multi-step form payload (projectType, projectTimeline, zipCode + contact) succeeds without optional fields
    const shortValid = quoteRequestSchema.safeParse({
      fullName: "Jordan Miller",
      email: "jordan@example.com",
      phone: "512-555-0199",
      zipCode: "78704",
      projectType: "full_home",
      projectTimeline: "within_1_month",
      budget: "Not sure yet",
      city: "Austin",
    });
    expect(shortValid.success).toBe(true);
    if (shortValid.success) {
      expect(shortValid.data.propertyType).toBe("house");
      expect(shortValid.data.budget).toBe("Not sure yet");
      expect(shortValid.data.city).toBe("Austin");
    }
  });

  it("resolves consultation booking URL safely to /book by default and preserves custom HTTPS URLs", () => {
    expect(resolveConsultationBookingUrl(null)).toBe(DEFAULT_CAL_BOOKING_URL);
    expect(
      resolveConsultationBookingUrl("https://cal.com/oakline-kitchen-bath/design-consultation"),
    ).toBe(DEFAULT_CAL_BOOKING_URL);
    expect(
      resolveConsultationBookingUrl("https://cal.com/areeba-saleem-wmw8nywe"),
    ).toBe(DEFAULT_CAL_BOOKING_URL);
    expect(resolveConsultationBookingUrl("javascript:alert(1)")).toBe(DEFAULT_CAL_BOOKING_URL);
    expect(resolveConsultationBookingUrl("https://cal.com/custom-client/call")).toBe(
      "https://cal.com/custom-client/call",
    );

    const prefilled = buildCalBookingUrl(DEFAULT_CAL_BOOKING_URL, {
      name: "Taylor Anderson",
      email: "Taylor@Example.com",
      leadId: "lead_123",
    });
    const parsed = new URL(prefilled, "https://oakline.local");
    expect(parsed.pathname).toBe("/book");
    expect(parsed.searchParams.get("name")).toBe("Taylor Anderson");
    expect(parsed.searchParams.get("email")).toBe("taylor@example.com");
    expect(parsed.searchParams.get("leadId")).toBe("lead_123");

    const absoluteEmailUrl = buildCalBookingUrl(
      DEFAULT_CAL_BOOKING_URL,
      { name: "Taylor", email: "taylor@example.com" },
      { absolute: true },
    );
    expect(absoluteEmailUrl).toMatch(/^https?:\/\/.+\/book\?/);

    const invalidEmailPrefill = buildCalBookingUrl(DEFAULT_CAL_BOOKING_URL, {
      name: "Taylor",
      email: "not-an-email",
    });
    expect(new URL(invalidEmailPrefill, "https://oakline.local").searchParams.get("email")).toBeNull();
  });

  it("normalizes 10-digit and +1 US phone numbers", () => {
    expect(normalizeUsPhone("5125550199")).toBe("(512) 555-0199");
    expect(normalizeUsPhone("+1 (512) 555-0199")).toBe("(512) 555-0199");
    expect(normalizeUsPhone("999")).toBeNull();
  });
});

describe("Email Template Rendering & Escaping", () => {
  const brand = {
    name: "Oakline Kitchen & Bath",
    primaryColor: "#2F4F46",
    bookingUrl: "https://cal.com/oakline-kitchen-bath/design-consultation",
    phone: "(512) 555-0194",
    serviceArea: "Greater Austin & Central Texas",
    isDemo: true,
  };

  const lead = {
    id: "lead_test_123",
    fullName: "Claire <script>alert(1)</script> Henderson",
    email: "claire@example.com",
    phone: "(512) 555-0112",
    zipCode: "80102",
    city: "Bennett",
    state: "CO",
    projectType: "kitchen",
    propertyType: "house",
    budget: "$5,000–$15,000",
    projectTimeline: "immediately",
    projectDescription: "Custom island and cabinetry upgrade.",
    whatsappOptIn: true,
    emailConsent: true,
    createdAt: new Date("2026-12-14T15:00:00Z"),
    unsubscribeUrl: "http://localhost:3000/api/unsubscribe?token=abc123",
    adminLeadUrl: "http://localhost:3000/admin/leads/lead_test_123",
  };

  it("renders Homeowner Welcome email with exact subject, booking calendar prefill button, and HTML escaping", () => {
    const rendered = renderCustomerConfirmationEmail(brand, lead);
    expect(rendered.subject).toBe("Your free design visit request – Oakline Kitchen & Bath");
    expect(rendered.html).toContain("Pick a time for your visit");
    expect(rendered.html).toContain("/book?");
    expect(rendered.html).toContain("Bennett, CO 80102");
    expect(rendered.html).toContain("Hi Claire");
    expect(rendered.html).not.toContain("<script>");
  });

  it("renders Owner Alert with exact structured subject, tap-to-call tel:, mailto:, and WhatsApp status", () => {
    const rendered = renderOwnerNotificationEmail(brand, lead);
    expect(rendered.subject).toBe(
      "New lead: Kitchen, $5,000–$15,000, Bennett CO 80102, Start: Immediately",
    );
    expect(rendered.html).toContain('href="tel:+15125550112"');
    expect(rendered.html).toContain('href="mailto:claire%40example.com"');
    expect(rendered.html).toContain("Yes (WhatsApp preferred)");
    expect(rendered.html).toContain("http://localhost:3000/admin/leads/lead_test_123");
  });

  it("renders 10-minute uncontacted Owner Reminder email with exact subject and quick-contact links", () => {
    const cleanLead = { ...lead, fullName: "Jordan Bennett" };
    const rendered = renderOwnerUncontactedReminderEmail(brand, cleanLead);
    expect(rendered.subject).toBe("Reminder: Jordan Bennett has not been contacted yet.");
    expect(rendered.html).toContain('href="tel:+15125550112"');
    expect(rendered.html).toContain('href="mailto:claire%40example.com"');
  });

  it("renders Day 1, Day 3, and Day 7 follow-ups with booking CTA and unsubscribe link", () => {
    const d1 = renderFollowUpDay1Email(brand, lead);
    const d3 = renderFollowUpDay3Email(brand, lead);
    const d7 = renderFollowUpDay7Email(brand, lead);

    expect(d1.subject).toBe("Following Up on Your Remodeling Project");
    expect(d3.subject).toBe("Let's Plan Your Kitchen or Bathroom Renovation");
    expect(d7.subject).toBe("Still Considering Your Remodeling Project?");

    for (const email of [d1, d3, d7]) {
      expect(email.html).toContain("/book?");
      expect(email.html).toContain("/api/unsubscribe?token=abc123");
    }
  });
});

describe("Follow-Up Scheduling Policy (Adapted from Remodeler-FollowUp-System)", () => {
  it("computes exact UTC +24h, +72h, and +168h timestamps and unique idempotency keys", () => {
    const base = new Date("2026-12-14T15:00:00.000Z");
    expect(calculateFollowUpTimestampUtc(base, 1).toISOString()).toBe("2026-12-15T15:00:00.000Z");
    expect(calculateFollowUpTimestampUtc(base, 3).toISOString()).toBe("2026-12-17T15:00:00.000Z");
    expect(calculateFollowUpTimestampUtc(base, 7).toISOString()).toBe("2026-12-21T15:00:00.000Z");

    expect(buildFollowUpIdempotencyKey("t1", "l1", 1)).toBe("followup:t1:l1:day:1");
    expect(buildFollowUpIdempotencyKey("t1", "l1", 3)).not.toBe(
      buildFollowUpIdempotencyKey("t1", "l1", 7),
    );
  });

  it("enforces optional 8 AM–8 PM tenant-local quiet hours and Sunday exclusion", () => {
    // 2026-12-14 is Monday; 15:00 UTC = 10:00 AM America/New_York (permitted)
    expect(
      isWithinSendingWindow({
        date: new Date("2026-12-14T15:00:00.000Z"),
        timezone: "America/New_York",
        allowSunday: false,
      }),
    ).toBe(true);

    // 2026-12-15 03:00 UTC = 10:00 PM EST Monday (outside 8 AM - 8 PM window)
    const lateNight = new Date("2026-12-15T03:00:00.000Z");
    expect(
      isWithinSendingWindow({
        date: lateNight,
        timezone: "America/New_York",
        allowSunday: false,
      }),
    ).toBe(false);

    const shifted = nextPermittedSendTimeUtc({
      date: lateNight,
      timezone: "America/New_York",
      allowSunday: false,
    });
    expect(
      isWithinSendingWindow({
        date: shifted,
        timezone: "America/New_York",
        allowSunday: false,
      }),
    ).toBe(true);

    // 2026-12-20 is Sunday; 16:00 UTC = 11:00 AM EST Sunday (excluded when allowSunday=false)
    expect(
      isWithinSendingWindow({
        date: new Date("2026-12-20T16:00:00.000Z"),
        timezone: "America/New_York",
        allowSunday: false,
      }),
    ).toBe(false);
  });
});

describe("Security Primitives (Passwords, Sessions, Webhooks, Rate Limiting)", () => {
  it("hashes and verifies PBKDF2 passwords safely", () => {
    const hash = hashPassword("StrongPassword2026!");
    expect(hash).toContain("pbkdf2_sha256$");
    expect(verifyPassword("StrongPassword2026!", hash)).toBe(true);
    expect(verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("signs, verifies, and rejects tampered or expired admin sessions", () => {
    const token = createSessionToken({
      userId: "u1",
      tenantId: "t1",
      email: "admin@example.com",
      name: "Admin",
      role: "owner",
    });
    const decoded = verifySessionToken(token);
    expect(decoded?.tenantId).toBe("t1");

    expect(verifySessionToken(`${token}tampered`)).toBeNull();

    const expired = createSessionToken(
      {
        userId: "u1",
        tenantId: "t1",
        email: "admin@example.com",
        name: "Admin",
        role: "owner",
      },
      -10,
    );
    expect(verifySessionToken(expired)).toBeNull();
  });

  it("verifies HMAC-SHA256 booking webhook signatures", () => {
    const secret = "test-webhook-secret-32-chars-minimum";
    const body = JSON.stringify({ triggerEvent: "BOOKING_CREATED" });
    const sig = crypto.createHmac("sha256", secret).update(body, "utf8").digest("hex");

    expect(verifyWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyWebhookSignature(body, `sha256=${sig}`, secret)).toBe(true);
    expect(verifyWebhookSignature(body, "invalid-sig", secret)).toBe(false);
    expect(verifyWebhookSignature(body, null, secret)).toBe(false);
  });

  it("enforces sliding-window rate limits", () => {
    resetRateLimits();
    expect(checkRateLimit("test:ip", 2, 60_000, 1000).allowed).toBe(true);
    expect(checkRateLimit("test:ip", 2, 60_000, 2000).allowed).toBe(true);
    const blocked = checkRateLimit("test:ip", 2, 60_000, 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("rejects placeholder secrets and example.com sender domains in production mode", () => {
    expect(isValidProductionSecret("replace_with_32_char_random_cron_secret", 16)).toBe(false);
    expect(isValidProductionSecret("a".repeat(32), 32)).toBe(true);

    const integrationDefaults = {
      smtpHost: "",
      smtpPort: 465,
      smtpUser: "",
      smtpPassword: "",
      smtpFromEmail: "demo@etalogics.com",
      smtpFromName: "Oakline Kitchen & Bath",
      internalAlertEmail: "",
      googleServiceAccountJson: "",
      googleServiceAccountEmail: "",
      googleServiceAccountPrivateKey: "",
    };

    expect(
      canSendLiveEmails({
        appUrl: "https://oakline.example.com",
        defaultTenantSlug: "oakline-kitchen-bath",
        emailLiveSending: true,
        resendApiKey: "re_live_realkey_1234567890",
        emailFrom: "Oakline <quotes@oaklinekitchenbath.example.com>",
        ownerNotificationEmail: "owner@realdomain.com",
        bookingUrl: "https://cal.com/oakline/consult",
        bookingWebhookSecret: "b".repeat(32),
        cronSecret: "c".repeat(32),
        sessionSecret: "s".repeat(64),
        isProduction: true,
        ...integrationDefaults,
      }),
    ).toBe(false);

    expect(
      canSendLiveEmails({
        appUrl: "https://oakline.com",
        defaultTenantSlug: "oakline-kitchen-bath",
        emailLiveSending: true,
        resendApiKey: "re_live_realkey_1234567890",
        emailFrom: "Oakline <quotes@oaklinekitchenbath.com>",
        ownerNotificationEmail: "owner@oaklinekitchenbath.com",
        bookingUrl: "https://cal.com/oakline/consult",
        bookingWebhookSecret: "b".repeat(32),
        cronSecret: "c".repeat(32),
        sessionSecret: "s".repeat(64),
        isProduction: true,
        ...integrationDefaults,
      }),
    ).toBe(true);

    const issues = validateProductionEnv({
      appUrl: "http://insecure.local",
      defaultTenantSlug: "oakline-kitchen-bath",
      emailLiveSending: true,
      resendApiKey: "re_placeholder_key",
      emailFrom: "Oakline <quotes@oakline.example.com>",
      ownerNotificationEmail: "owner@oakline.example.com",
      bookingUrl: "https://cal.com/oakline/consult",
      bookingWebhookSecret: "replace_with_webhook",
      cronSecret: "short",
      sessionSecret: "local-development-session-secret-change-in-production-64chars",
      isProduction: true,
      ...integrationDefaults,
    });
    expect(issues.length).toBeGreaterThanOrEqual(5);

    // SMTP configuration gating: simulation_only when EMAIL_LIVE_SENDING=false or password is placeholder
    const smtpBase = {
      appUrl: "https://funnel-remodeler.vercel.app",
      defaultTenantSlug: "oakline-kitchen-bath",
      emailLiveSending: false,
      smtpHost: "smtp.hostinger.com",
      smtpPort: 465,
      smtpUser: "demo@etalogics.com",
      smtpPassword: "real-mailbox-password-value",
      smtpFromEmail: "demo@etalogics.com",
      smtpFromName: "Oakline Kitchen & Bath",
      resendApiKey: "re_placeholder_key",
      emailFrom: "Oakline Kitchen & Bath <demo@etalogics.com>",
      ownerNotificationEmail: "demo@etalogics.com",
      bookingUrl: "https://cal.com/areeba-saleem-wmw8nywe",
      bookingWebhookSecret: "b".repeat(32),
      cronSecret: "c".repeat(32),
      sessionSecret: "s".repeat(64),
      internalAlertEmail: "demo@etalogics.com",
      googleServiceAccountJson: "",
      googleServiceAccountEmail: "",
      googleServiceAccountPrivateKey: "",
      isProduction: true,
    };

    expect(isSmtpConfigured(smtpBase)).toBe(true);
    expect(canSendLiveSmtp(smtpBase)).toBe(false);
    expect(resolveEmailDeliveryMode(smtpBase)).toBe("simulation_only");

    const liveSmtp = { ...smtpBase, emailLiveSending: true };
    expect(canSendLiveSmtp(liveSmtp)).toBe(true);
    expect(resolveEmailDeliveryMode(liveSmtp)).toBe("live_smtp");
    expect(
      resolveEffectiveSender("Oakline Kitchen & Bath <quotes@oaklinekitchenbath.example.com>", liveSmtp),
    ).toBe("Oakline Kitchen & Bath <demo@etalogics.com>");
    expect(formatSenderAddress("Oakline\r\nBcc:evil@x.com", "demo@etalogics.com")).toBe(
      "OaklineBcc:evil@x.com <demo@etalogics.com>",
    );
  });

  it("configures vercel.json with a daily cron schedule compatible with Vercel Free plan", () => {
    const vercelConfig = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "vercel.json"), "utf8"),
    ) as { crons?: Array<{ path: string; schedule: string }> };

    expect(vercelConfig.crons).toHaveLength(1);
    expect(vercelConfig.crons?.[0].path).toBe("/api/cron/follow-ups");
    const [minute, hour, dayOfMonth, month, dayOfWeek] =
      vercelConfig.crons![0].schedule.trim().split(/\s+/);
    expect(minute).toMatch(/^\d+$/);
    expect(hour).toMatch(/^\d+$/);
    expect(dayOfMonth).toBe("*");
    expect(month).toBe("*");
    expect(dayOfWeek).toBe("*");
  });

  it("handles database initialization failures safely during SSR without unhandled exceptions", async () => {
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const brokenDb = {
      tenant: {
        findFirst: async () => {
          const e = new Error("Can't reach database server at secret-host:5432") as Error & {
            code?: string;
          };
          e.name = "PrismaClientInitializationError";
          e.code = "P1001";
          throw e;
        },
      },
    } as unknown as PrismaClient;

    const result = await resolveTenantBySlugSafe("oakline-kitchen-bath", brokenDb);
    expect(result).toBeNull();
    expect(errSpy).toHaveBeenCalled();
    const logged = String(errSpy.mock.calls[0]?.[0] || "");
    expect(logged).toContain("P1001");
    expect(logged).not.toContain("secret-host");

    const info = classifyDatabaseError({ name: "PrismaClientKnownRequestError", code: "P2021" });
    expect(info.isDatabaseUnavailable).toBe(true);
    expect(info.isSchemaMissing).toBe(true);
    expect(info.code).toBe("P2021");

    const connInfo = classifyDatabaseError({
      name: "PrismaClientInitializationError",
      code: "P1001",
    });
    expect(connInfo.isDatabaseUnavailable).toBe(true);
    expect(connInfo.isSchemaMissing).toBe(false);

    const otherInfo = classifyDatabaseError(new Error("Unexpected validation bug"));
    expect(otherInfo.isDatabaseUnavailable).toBe(false);
    expect(otherInfo.isSchemaMissing).toBe(false);

    // Malformed password hashes must fail closed without throwing
    expect(verifyPassword("StrongPassword2026!", "")).toBe(false);
    expect(verifyPassword("StrongPassword2026!", "pbkdf2_sha256$salt$not-valid-hex!")).toBe(false);
    expect(verifyPassword("StrongPassword2026!", "bcrypt$invalid")).toBe(false);

    errSpy.mockRestore();
  });
});
