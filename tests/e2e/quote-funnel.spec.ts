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

test.describe("Oakline Kitchen & Bath Automated Quote Funnel E2E", () => {
  test("TEST 1–8 E2E: landing page -> quote submission -> thank-you -> admin login -> simulate Day 1 -> book & suppress", async ({
    page,
  }) => {
    const uniqueSuffix = Date.now();
    const testEmail = `e2e.homeowner.${uniqueSuffix}@example.com`;

    // 1. Open landing page and verify brand, images, and sections
    await page.goto("/");
    await expect(page.getByText("Oakline Kitchen & Bath").first()).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Spaces built with clear scopes/i }),
    ).toBeVisible();

    // Verify all renovation images load cleanly when scrolled into view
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

    // 2. Complete the short 4-step free in-home design visit form
    await page.locator('[data-project-option="kitchen"]').click();
    await page.locator('[data-timeline-option="1_3_months"]').click();
    await page.fill("#zipCode", "78704");
    await page.getByRole("button", { name: /Continue/i }).click();
    await page.fill("#fullName", "Taylor Anderson");
    await page.fill("#phone", "(512) 555-0166");
    await page.fill("#email", testEmail);
    await page.fill(
      "#projectDescription",
      "Full kitchen renovation with white oak cabinetry, quartz island, and updated lighting.",
    );

    await page.getByRole("button", { name: "Book My Free In-Home Design Visit" }).click();

    // 3. Verify thank-you redirect, new call/text message, and optional time picker below
    await page.waitForURL(/\/thank-you\?leadId=/);
    await expect(
      page.getByText(/we'll call or text you in the next few minutes to book your free design visit\./i),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Or pick a time yourself" })).toBeVisible();
    await expect(page.getByText(/Reference ID:/i)).toBeVisible();

    // 4. Open lead details via Admin Demo link -> sign in as admin
    await page
      .getByRole("link", { name: /Inspect Lead, Visit Confirmation & 24h\/2h Reminders/i })
      .click();
    await expect(page.getByRole("heading", { name: "Admin Dashboard Sign In" })).toBeVisible();
    await page.fill("#admin-email", ADMIN_EMAIL);
    await page.fill("#admin-password", ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();

    // 5. Verify lead details, owner notification logged (email-confirm step removed), and Day 1/3/7 schedule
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

    // 9. Verify Admin Integrations settings page (Google Sheets, Webhook, Follow-Up Toggle, Delivery Monitoring)
    await page.getByRole("link", { name: "Integrations" }).click();
    await expect(page.getByRole("heading", { name: "Integrations & Lead Routing" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /1\. Google Sheets Integration/i })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /2\. Configurable Outbound Webhook/i }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: /3\. Follow-Up Emails/i })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Integration Delivery Monitoring" }),
    ).toBeVisible();
    await expect(page.getByText(/owner email/i).first()).toBeVisible();

    // Toggle Follow-Up Emails OFF -> Save -> Toggle back ON -> Save cleanly
    const followUpCheckbox = page.locator("#followUpEmailsEnabled");
    await expect(followUpCheckbox).toBeChecked();
    await followUpCheckbox.uncheck();
    await page.getByRole("button", { name: "Save Integration Settings" }).click();
    await expect(page.getByText(/Integration and routing settings saved\./i)).toBeVisible();
    await expect(followUpCheckbox).not.toBeChecked();

    await followUpCheckbox.check();
    await page.getByRole("button", { name: "Save Integration Settings" }).click();
    await expect(page.getByText(/Integration and routing settings saved\./i)).toBeVisible();
    await expect(followUpCheckbox).toBeChecked();

    // 10. Verify Manager Demo Studio (Live Demo Google Sheet & Demo Zapier Webhook Inspector)
    await page.getByRole("link", { name: "Demo Studio", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Manager Demo Studio & Live API Inspector/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Oakline Kitchen & Bath — Demo Leads Sheet/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Demo Zapier Catch Hook Inspector" }),
    ).toBeVisible();
  });

  test("Version 2 (/v2): editorial scroll story, finish switcher, security headers, and live quote submission", async ({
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

    // Verify V2 hero & finish switcher
    await expect(page.getByRole("heading", { name: /A kitchen\s*of your own\./i })).toBeVisible();

    // Click "Midnight" finish card in "One room. Four ways to live in it."
    const midnightCard = page.getByRole("button", { name: /See the kitchen in midnight/i });
    await midnightCard.scrollIntoViewIfNeeded();
    await midnightCard.click();
    await expect(page.getByRole("radio", { name: "Midnight" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    // Verify critical V2 WebP images load cleanly
    const v2HeroImg = page.locator('img[src="/v2/img/k1-empty-2400.webp"]');
    await expect
      .poll(async () =>
        v2HeroImg.evaluate((el: HTMLImageElement) => (el.complete ? el.naturalWidth : 0)),
      )
      .toBeGreaterThan(0);

    // Submit via Version 2 short 4-step form -> wired to POST /api/leads -> redirects to /thank-you
    const uniqueSuffix = Date.now();
    await page.locator('[data-v2-project="kitchen"]').click();
    await page.locator('[data-v2-timeline="1_3_months"]').click();
    await page.fill("#v2-zipCode", "78704");
    await page.getByRole("button", { name: /Continue/i }).click();
    await page.fill("#v2-fullName", "Evelyn Brooks");
    await page.fill("#v2-phone", "(512) 555-0196");
    await page.fill("#v2-email", `e2e.v2.${uniqueSuffix}@example.com`);
    await page.fill(
      "#v2-projectDescription",
      "Midnight navy kitchen cabinetry with honed travertine island and warm recessed LED lighting.",
    );

    await page.getByRole("button", { name: "Book my free in-home design visit" }).click();
    await page.waitForURL(/\/thank-you\?leadId=/);
    await expect(page.getByText(/Thanks, Evelyn/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Or pick a time yourself" })).toBeVisible();
  });
});
