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

test.describe("Oakline Kitchen & Bath Automated Quote Funnel E2E", () => {
  test("V1 E2E: landing page, Cal.com CTA, 4-step form validation & state preservation, thank-you prefill, and admin workflow", async ({
    page,
  }) => {
    const uniqueSuffix = Date.now();
    const testEmail = `e2e.homeowner.${uniqueSuffix}@example.com`;

    // 1. Open V1 landing page and verify brand, Cal.com booking section, and images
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

    const images = page.locator("img");
    const imgCount = await images.count();
    expect(imgCount).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < imgCount; i += 1) {
      const img = images.nth(i);
      await img.scrollIntoViewIfNeeded();
      await expect
        .poll(async () => img.evaluate((el: HTMLImageElement) => (el.complete ? el.naturalWidth : 0)))
        .toBeGreaterThan(0);
    }

    // 2. Verify Step 1 validation before selecting project type
    await page.getByRole("button", { name: "Continue to Project Details" }).click();
    await expect(page.getByText(/Please complete the required project selections/i)).toBeVisible();

    // Complete Step 1 (Project Type + Property Type)
    await page.locator('[data-project-option="kitchen"]').click();
    await page.locator('[data-property-option="house"]').click();
    await page.getByRole("button", { name: "Continue to Project Details" }).click();

    // Step 2: Select Budget + Timeline, navigate Back to verify state is preserved, then Continue
    await page.locator('[data-budget-option="$30,000–$50,000"]').click();
    await page.locator('[data-timeline-option="within_1_month"]').click();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.locator('[data-project-option="kitchen"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByRole("button", { name: "Continue to Project Details" }).click();
    await expect(page.locator('[data-budget-option="$30,000–$50,000"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByRole("button", { name: "Continue to Location" }).click();

    // Step 3: Validate invalid ZIP first, then enter valid ZIP + optional City
    await page.fill("#zipCode", "ABC");
    await page.getByRole("button", { name: "Continue to Contact Info" }).click();
    await expect(page.getByText(/Please enter a valid 5-digit US ZIP code/i).first()).toBeVisible();

    await page.fill("#zipCode", "78704");
    await page.fill("#city", "Austin");
    await page.getByRole("button", { name: "Continue to Contact Info" }).click();

    // Step 4: Contact info + submit
    await page.fill("#fullName", "Taylor Anderson");
    await page.fill("#email", testEmail);
    await page.fill("#phone", "(512) 555-0166");
    await page.fill(
      "#projectDescription",
      "Full kitchen renovation with white oak cabinetry, quartz island, and updated lighting.",
    );

    await page.getByRole("button", { name: "Request My Free Design Visit" }).click();

    // 3. Verify upgraded thank-you page, no email leaked in URL, and Cal.com prefilled CTA
    await page.waitForURL(/\/thank-you\?leadId=/);
    expect(page.url()).not.toContain(encodeURIComponent(testEmail));
    expect(page.url()).not.toContain(testEmail);

    await expect(
      page.getByRole("heading", { name: "Thank You! Your Project Request Has Been Received." }),
    ).toBeVisible();
    await expect(
      page.getByText("Our team will review your project details and contact you shortly."),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Wait for our team to contact you" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Schedule a consultation call yourself" }),
    ).toBeVisible();

    const thankYouCal = page.locator('[data-cal-booking-cta="thank-you"]');
    await expect(thankYouCal).toHaveAttribute("target", "_blank");
    const calHref = await thankYouCal.getAttribute("href");
    expect(calHref).toContain(CAL_BOOKING_URL);
    expect(calHref).toContain("name=Taylor+Anderson");
    expect(calHref).toContain(`email=${encodeURIComponent(testEmail)}`);

    // 4. Open lead details via Admin Demo link -> sign in as admin
    await page
      .getByRole("link", { name: /Inspect Lead, Visit Confirmation & 24h\/2h Reminders/i })
      .click();
    await expect(page.getByRole("heading", { name: "Admin Dashboard Sign In" })).toBeVisible();
    await page.fill("#admin-email", ADMIN_EMAIL);
    await page.fill("#admin-password", ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();

    // 5. Verify lead details, owner notification logged, and Day 1/3/7 schedule
    await expect(page.getByRole("heading", { name: /Taylor Anderson/i })).toBeVisible();
    await expect(page.getByText("Day 1 Follow-Up").first()).toBeVisible();
    await expect(page.getByText("Day 3 Follow-Up").first()).toBeVisible();
    await expect(page.getByText(/Day 7 Follow-Up\s+pending/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /owner notification/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /customer confirmation/i })).toHaveCount(0);

    // 6. Trigger Demo Day 1 Follow-Up immediately
    await page.getByRole("button", { name: "Demo: Trigger Day 1" }).click();
    await expect(page.getByText(/Day 1 follow-up simulated and logged/i)).toBeVisible();

    // 7. Mark lead as Booked -> verify remaining Day 3 & Day 7 cancelled AND 24h/2h visit reminders scheduled
    await page.getByRole("button", { name: "Mark as Booked" }).click();
    await expect(
      page.getByText(/Lead marked as Booked\. 2 pending follow-up\(s\) cancelled automatically\./i),
    ).toBeVisible();
    await expect(page.getByText("24-Hour Reminder")).toBeVisible();
    await expect(page.getByText("2-Hour Reminder")).toBeVisible();
    await expect(page.getByRole("button", { name: /visit confirmation/i })).toBeVisible();

    // 8. Verify Admin Overview dashboard shows KPIs and the booked lead
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { name: "Quote Funnel Dashboard" })).toBeVisible();
    await expect(page.getByText(testEmail)).toBeVisible();

    // 9. Verify Admin Integrations settings page
    await page.getByRole("link", { name: "Integrations" }).click();
    await expect(page.getByRole("heading", { name: "Integrations & Lead Routing" })).toBeVisible();
    const followUpCheckbox = page.locator("#followUpEmailsEnabled");
    await expect(followUpCheckbox).toBeChecked();
    await followUpCheckbox.uncheck();
    await page.getByRole("button", { name: "Save Integration Settings" }).click();
    await expect(page.getByText(/Integration and routing settings saved\./i)).toBeVisible();
    await followUpCheckbox.check();
    await page.getByRole("button", { name: "Save Integration Settings" }).click();
    await expect(page.getByText(/Integration and routing settings saved\./i)).toBeVisible();

    // 10. Verify Manager Demo Studio
    await page.getByRole("link", { name: "Demo Studio", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Manager Demo Studio & Live API Inspector/i }),
    ).toBeVisible();
  });

  test("Version 2 (/v2): editorial scroll story, Cal.com booking section, security headers, and upgraded 4-step submission", async ({
    page,
  }) => {
    const resp = await page.goto("/v2");
    expect(resp?.status()).toBe(200);

    // Verify hardened HTTP security headers
    const headers = resp?.headers() ?? {};
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-powered-by"]).toBeUndefined();

    // Verify V2 hero, finish switcher, and Cal.com consultation section
    await expect(page.getByRole("heading", { name: /A kitchen\s*of your own\./i })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Let's Discuss Your\s*Remodeling Project/i }),
    ).toBeVisible();

    const v2CalBtn = page.locator('[data-cal-booking-cta="v2-section"]');
    await expect(v2CalBtn).toHaveAttribute("href", CAL_BOOKING_URL);
    await expect(v2CalBtn).toHaveAttribute("target", "_blank");

    const midnightCard = page.getByRole("button", { name: /See the kitchen in midnight/i });
    await midnightCard.scrollIntoViewIfNeeded();
    await midnightCard.click();
    await expect(page.getByRole("radio", { name: "Midnight" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    // Submit via upgraded Version 2 4-step form
    const uniqueSuffix = Date.now();
    const v2Email = `e2e.v2.${uniqueSuffix}@example.com`;
    await page.locator('[data-v2-project="kitchen"]').click();
    await page.locator('[data-v2-property="house"]').click();
    await page.locator("#v2-estimate-form").getByRole("button", { name: /Continue/i }).click();

    await page.locator('[data-v2-budget="$30,000–$50,000"]').click();
    await page.locator('[data-v2-timeline="1_3_months"]').click();
    await page.locator("#v2-estimate-form").getByRole("button", { name: /Continue/i }).click();

    await page.fill("#v2-zipCode", "78704");
    await page.fill("#v2-city", "Austin");
    await page.locator("#v2-estimate-form").getByRole("button", { name: /Continue/i }).click();

    await page.fill("#v2-fullName", "Evelyn Brooks");
    await page.fill("#v2-email", v2Email);
    await page.fill("#v2-phone", "(512) 555-0196");
    await page.fill(
      "#v2-projectDescription",
      "Midnight navy kitchen cabinetry with honed travertine island and warm recessed LED lighting.",
    );

    await page.getByRole("button", { name: "Request My Free Design Visit" }).click();
    await page.waitForURL(/\/thank-you\?leadId=/);
    await expect(
      page.getByRole("heading", { name: "Thank You! Your Project Request Has Been Received." }),
    ).toBeVisible();
    const thankYouCal = page.locator('[data-cal-booking-cta="thank-you"]');
    const href = await thankYouCal.getAttribute("href");
    expect(href).toContain(CAL_BOOKING_URL);
    expect(href).toContain("name=Evelyn+Brooks");
    expect(href).toContain(`email=${encodeURIComponent(v2Email)}`);
  });

  test("Mobile responsive check (390x844): V1, /quote, /v2, and /thank-you render cleanly without overflow", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    for (const route of ["/", "/quote", "/v2", "/thank-you"]) {
      const resp = await page.goto(route);
      expect(resp?.status()).toBe(200);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(2);
    }

    // Verify Cal.com booking CTA is visible on mobile /thank-you
    const mobileCal = page.locator('[data-cal-booking-cta="thank-you"]');
    await expect(mobileCal).toBeVisible();
    await expect(mobileCal).toHaveAttribute("href", CAL_BOOKING_URL);

    await context.close();
  });
});
