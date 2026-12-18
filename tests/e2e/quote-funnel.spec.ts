import fs from "fs";
import path from "path";
import { expect, test } from "@playwright/test";

function readLocalEnvVar(key: string): string {
  if (process.env[key]) return process.env[key]!;
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return "";
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    if (line.startsWith(`${key}=`)) {
      return line.slice(key.length + 1).trim();
    }
  }
  return "";
}

const ADMIN_EMAIL = readLocalEnvVar("SEED_ADMIN_EMAIL");
const ADMIN_PASSWORD = readLocalEnvVar("SEED_ADMIN_PASSWORD");
const CAL_BOOKING_URL = "https://cal.com/areeba-saleem-wmw8nywe";
const ARTIFACT_DIR = process.env.SCREENSHOT_DIR || "";

test.describe("Oakline Kitchen & Bath Automated Quote Funnel E2E", () => {
  test("V1 E2E: Steps 1–7 (unticked consent, ZIP 80102 -> Bennett, Colorado, WhatsApp opt-in, thank-you cleanup, Mark as contacted & 10m reminder)", async ({
    page,
  }) => {
    const uniqueSuffix = Date.now();
    const testEmail = `e2e.homeowner.${uniqueSuffix}@example.com`;

    // 1. Open V1 landing page and verify brand + Cal.com booking section
    await page.goto("/");
    await expect(page.getByText("Oakline Kitchen & Bath").first()).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Spaces built with clear scopes/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Let's Discuss Your Remodeling Project" }),
    ).toBeVisible();

    const v1CalBtn = page.locator('[data-cal-booking-cta="v1-section"]');
    await expect(v1CalBtn).toHaveAttribute("href", CAL_BOOKING_URL);
    await expect(v1CalBtn).toHaveAttribute("target", "_blank");
    await expect(v1CalBtn).toHaveAttribute("rel", /noopener/);

    // 2. Step 1 validation & selection
    await page.getByRole("button", { name: "Continue to Project Details" }).click();
    await expect(page.getByText(/Please complete the required project selections/i)).toBeVisible();

    await page.locator('[data-project-option="kitchen"]').click();
    await page.locator('[data-property-option="house"]').click();
    await page.getByRole("button", { name: "Continue to Project Details" }).click();

    // Step 2: Select Budget + Timeline, test Back/Next state preservation
    await page.locator('[data-budget-option="$5,000–$15,000"]').click();
    await page.locator('[data-timeline-option="immediately"]').click();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.locator('[data-project-option="kitchen"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByRole("button", { name: "Continue to Project Details" }).click();
    await page.getByRole("button", { name: "Continue to Location" }).click();

    // STEP 2 & 3: No street address field; typing ZIP 80102 auto-fills "Bennett, Colorado" (editable)
    await expect(page.locator('input[name="streetAddress"]')).toHaveCount(0);
    await page.fill("#zipCode", "80102");
    await expect(page.locator("#city")).toHaveValue("Bennett, Colorado", { timeout: 10000 });
    await page.getByRole("button", { name: "Continue to Contact Info" }).click();

    // STEP 1 & 4: Consent MUST be unticked by default; WhatsApp opt-in checkbox under phone
    await expect(page.locator("#emailConsent")).not.toBeChecked();
    await expect(page.locator("#whatsappOptIn")).not.toBeChecked();
    await expect(
      page.getByText(
        "I agree that Oakline Kitchen & Bath may contact me by phone, text, email or WhatsApp about my request. Message and data rates may apply. Reply STOP to opt out.",
      ),
    ).toBeVisible();

    await page.fill("#fullName", "Taylor Anderson");
    await page.fill("#email", testEmail);
    await page.fill("#phone", "(512) 555-0166");
    await page.fill(
      "#projectDescription",
      "Full kitchen renovation with white oak cabinetry, quartz island, and updated lighting.",
    );

    // Submitting without ticking consent MUST fail cleanly
    await page.getByRole("button", { name: "Request My Free Design Visit" }).click();
    await expect(page.getByText(/Please tick the consent box/i).first()).toBeVisible();

    // Tick WhatsApp choice + consent, then submit
    await page.locator("#whatsappOptIn").check();
    await page.locator("#emailConsent").check();
    await page.getByRole("button", { name: "Request My Free Design Visit" }).click();

    // STEP 6: Verify cleaned-up Thank-You page
    await page.waitForURL(/\/thank-you\?leadId=/);
    expect(page.url()).not.toContain(testEmail);
    await expect(
      page.getByRole("heading", { name: "Thank You! Your Project Request Has Been Received." }),
    ).toBeVisible();
    await expect(page.getByText(/Reference ID:/i)).toHaveCount(0);
    await expect(page.getByText(/Request Confirmed/i)).toHaveCount(0);
    await expect(
      page.getByRole("heading", {
        name: "We'll contact you in the next 5 minutes to book your free design visit",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Schedule a consultation call yourself" }),
    ).toBeVisible();
    // Duplicate bottom section MUST be gone
    await expect(
      page.getByRole("heading", { name: "Ready to pick a time on our calendar?" }),
    ).toHaveCount(0);

    const thankYouCal = page.locator('[data-cal-booking-cta="thank-you"]');
    await expect(thankYouCal).toHaveAttribute("target", "_blank");
    const calHref = await thankYouCal.getAttribute("href");
    expect(calHref).toContain(CAL_BOOKING_URL);
    expect(calHref).toContain("name=Taylor+Anderson");
    expect(calHref).toContain(`email=${encodeURIComponent(testEmail)}`);

    // STEP 7: Open Admin Demo -> Sign in -> Verify city/state/WhatsApp, trigger 10m reminder, Mark as contacted
    await page
      .getByRole("link", { name: /Inspect Lead, Welcome Email & Owner Alerts in Admin Demo/i })
      .click();
    await expect(page.getByRole("heading", { name: "Admin Dashboard Sign In" })).toBeVisible();
    await page.fill("#admin-email", ADMIN_EMAIL);
    await page.fill("#admin-password", ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();

    await expect(page.getByRole("heading", { name: /Taylor Anderson/i })).toBeVisible();
    await expect(page.getByText("Bennett CO 80102", { exact: true })).toBeVisible();
    await expect(page.getByText("Yes (WhatsApp preferred)")).toBeVisible();
    await expect(page.getByRole("button", { name: /owner notification/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /customer confirmation/i })).toBeVisible();

    // Trigger 10-minute uncontacted owner reminder in Demo mode
    await page.getByRole("button", { name: "Demo: Trigger 10m Reminder" }).click();
    await expect(
      page.getByText(/10-minute uncontacted owner reminder email generated and logged/i),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /owner uncontacted reminder/i })).toBeVisible();

    // Click "Mark as contacted"
    await page.getByRole("button", { name: "Mark as contacted" }).click();
    await expect(page.getByText(/Lead marked as contacted/i)).toBeVisible();
    await expect(page.getByText(/Contacted \(/i)).toBeVisible();

    // Verify existing follow-up trigger + Mark as Booked + 24h/2h reminders + Admin Settings + Demo Studio
    await page.getByRole("button", { name: "Demo: Trigger Day 1" }).click();
    await expect(page.getByText(/Day 1 follow-up simulated and logged/i)).toBeVisible();

    await page.getByRole("button", { name: "Mark as Booked" }).click();
    await expect(
      page.getByText(/Lead marked as Booked\. 2 pending follow-up\(s\) cancelled automatically\./i),
    ).toBeVisible();
    await expect(page.getByText("24-Hour Reminder")).toBeVisible();
    await expect(page.getByText("2-Hour Reminder")).toBeVisible();
  });

  test("Version 2 (/v2): unticked consent, ZIP 80102 auto-fill, WhatsApp opt-in, security headers, and submission", async ({
    page,
  }) => {
    const resp = await page.goto("/v2");
    expect(resp?.status()).toBe(200);

    const headers = resp?.headers() ?? {};
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["x-powered-by"]).toBeUndefined();

    const uniqueSuffix = Date.now();
    const v2Email = `e2e.v2.${uniqueSuffix}@example.com`;
    await page.locator('[data-v2-project="kitchen"]').click();
    await page.locator('[data-v2-property="house"]').click();
    await page.locator("#v2-estimate-form").getByRole("button", { name: /Continue/i }).click();

    await page.locator('[data-v2-budget="$30,000–$50,000"]').click();
    await page.locator('[data-v2-timeline="1_3_months"]').click();
    await page.locator("#v2-estimate-form").getByRole("button", { name: /Continue/i }).click();

    await page.fill("#v2-zipCode", "80102");
    await expect(page.locator("#v2-city")).toHaveValue("Bennett, Colorado", { timeout: 10000 });
    await page.locator("#v2-estimate-form").getByRole("button", { name: /Continue/i }).click();

    await expect(page.locator("#v2-emailConsent")).not.toBeChecked();
    await expect(page.locator("#v2-whatsappOptIn")).not.toBeChecked();

    await page.fill("#v2-fullName", "Evelyn Brooks");
    await page.fill("#v2-email", v2Email);
    await page.fill("#v2-phone", "(512) 555-0196");
    await page.locator("#v2-emailConsent").check();
    await page.getByRole("button", { name: "Request My Free Design Visit" }).click();

    await page.waitForURL(/\/thank-you\?leadId=/);
    await expect(
      page.getByRole("heading", { name: "Thank You! Your Project Request Has Been Received." }),
    ).toBeVisible();
  });

  test("STEP 8 Mobile phone test (390x844): submits full test lead and captures manager screenshots", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    const uniqueSuffix = Date.now();
    const mobileEmail = `jordan.bennett.${uniqueSuffix}@example.com`;

    await page.goto("/quote");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);

    // Step 1: Kitchen + House
    await page.locator('[data-project-option="kitchen"]').click();
    await page.locator('[data-property-option="house"]').click();
    await page.getByRole("button", { name: "Continue to Project Details" }).click();

    // Step 2: $5,000-$15,000 + Immediately
    await page.locator('[data-budget-option="$5,000–$15,000"]').click();
    await page.locator('[data-timeline-option="immediately"]').click();
    await page.getByRole("button", { name: "Continue to Location" }).click();

    // Step 3: ZIP 80102 -> auto-fills Bennett, Colorado
    await page.fill("#zipCode", "80102");
    await expect(page.locator("#city")).toHaveValue("Bennett, Colorado", { timeout: 10000 });
    await page.getByRole("button", { name: "Continue to Contact Info" }).click();

    // Step 4: Verify empty consent box in fresh mobile private context
    await expect(page.locator("#emailConsent")).not.toBeChecked();
    await page.fill("#fullName", "Jordan Bennett");
    await page.fill("#email", mobileEmail);
    await page.fill("#phone", "(303) 555-0188");

    if (ARTIFACT_DIR) {
      await page.locator("#emailConsent").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: path.join(ARTIFACT_DIR, "step8_empty_consent_box.png"),
        fullPage: false,
      });
    }

    await page.locator("#whatsappOptIn").check();
    await page.locator("#emailConsent").check();
    await page.getByRole("button", { name: "Request My Free Design Visit" }).click();

    await page.waitForURL(/\/thank-you\?leadId=/);
    const leadId = new URL(page.url()).searchParams.get("leadId") || "";
    expect(leadId).toBeTruthy();

    await expect(
      page.getByRole("heading", { name: "Thank You! Your Project Request Has Been Received." }),
    ).toBeVisible();

    if (ARTIFACT_DIR) {
      await page.screenshot({
        path: path.join(ARTIFACT_DIR, "step8_thank_you_page.png"),
        fullPage: true,
      });

      // Sign in as admin on desktop viewport to trigger 10m reminder & capture clean HTML screenshots of all 3 emails
      const adminPage = await context.newPage();
      await adminPage.setViewportSize({ width: 720, height: 900 });
      await adminPage.goto(`/admin/leads/${leadId}`);
      await adminPage.fill("#admin-email", ADMIN_EMAIL);
      await adminPage.fill("#admin-password", ADMIN_PASSWORD);
      await adminPage.getByRole("button", { name: "Sign In" }).click();
      await expect(adminPage.getByRole("heading", { name: /Jordan Bennett/i })).toBeVisible();

      await adminPage.getByRole("button", { name: "Demo: Trigger 10m Reminder" }).click();
      await expect(
        adminPage.getByText(/10-minute uncontacted owner reminder email generated and logged/i),
      ).toBeVisible();

      const apiResp = await adminPage.evaluate(async (id) => {
        const r = await fetch(`/api/leads/${id}`);
        return (await r.json()) as {
          lead: { emailLogs: Array<{ emailType: string; subject: string; htmlBody: string | null }> };
        };
      }, leadId);

      const renderEmailScreenshot = async (emailType: string, filename: string) => {
        const log = apiResp.lead.emailLogs.find((e) => e.emailType === emailType);
        expect(log).toBeDefined();
        const previewPage = await context.newPage();
        await previewPage.setViewportSize({ width: 680, height: 820 });
        await previewPage.setContent(
          `<div style="background:#111827;color:#F9FAFB;padding:12px 18px;font-family:system-ui,sans-serif;font-size:13px;"><strong>Subject:</strong> ${log!.subject}</div>${log!.htmlBody || ""}`,
        );
        await previewPage.screenshot({
          path: path.join(ARTIFACT_DIR, filename),
          fullPage: true,
        });
        await previewPage.close();
      };

      await renderEmailScreenshot("customer_confirmation", "step8_homeowner_welcome_email.png");
      await renderEmailScreenshot("owner_notification", "step8_owner_alert_email.png");
      await renderEmailScreenshot(
        "owner_uncontacted_reminder",
        "step8_owner_10m_reminder_email.png",
      );
      await adminPage.close();
    }

    await context.close();
  });
});
