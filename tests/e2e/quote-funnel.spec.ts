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

test.describe("Oakline Kitchen & Bath Automated Quote Funnel E2E (Unified V2)", () => {
  test("Root (/) unified V2: security headers, 3D designer, price guide, style modal, quote modal (Steps 1–7), thank-you & admin workflow", async ({
    page,
  }) => {
    const uniqueSuffix = Date.now();
    const testEmail = `e2e.homeowner.${uniqueSuffix}@example.com`;

    // 1. Load unified root landing page and verify security headers
    const resp = await page.goto("/");
    expect(resp?.status()).toBe(200);

    const headers = resp?.headers() ?? {};
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["x-powered-by"]).toBeUndefined();

    // Verify new V2 brand & zero exposed developer notes or old V1/V2 switcher text
    await expect(page.getByText("Oakline").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: /A kitchen built around how you/i })).toBeVisible();
    await expect(page.getByText(/assets\/js\/config\.js/i)).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Version 2/i })).toHaveCount(0);

    // Verify booking CTA points to the live built-in /book calendar (no external 404)
    const calBtn = page.locator('[data-cal-booking-cta="landing-section"]');
    await expect(calBtn).toHaveAttribute("href", "/book");

    // Verify Finish Library carousel switches finishes
    await expect(page.locator("[data-carousel-title]")).toHaveText("Natural oak");
    await page.getByRole("button", { name: "Next finish" }).click();
    await expect(page.locator("[data-carousel-title]")).toHaveText("Midnight");

    // Verify Style detail dialog opens cleanly with valid non-empty image src
    await page.getByRole("button", { name: "More about Walnut & travertine" }).click();
    const detailImg = page.locator("[data-detail-image]");
    await expect(detailImg).toBeVisible();
    await expect(detailImg).toHaveAttribute("src", /\/v2\/img\/d-walnut-side-1400\.webp/);
    await page.locator("[data-detail] button").first().click();

    // Verify Price Guide updates dynamically when cabinet run slider changes
    const initialEstimate = (await page.locator("[data-estimate-total]").textContent()) || "";
    await page.locator("[data-run]").fill("32");
    await page.locator("[data-run]").dispatchEvent("input");
    await expect(page.locator("[data-run-output]")).toHaveText("32 ft");
    const updatedEstimate = (await page.locator("[data-estimate-total]").textContent()) || "";
    expect(updatedEstimate).not.toBe(initialEstimate);

    // Walk through 3D Kitchen Designer 4 steps -> click "Request a quote for this plan"
    const planner = page.locator("[data-planner]");
    await planner.scrollIntoViewIfNeeded();
    await expect(planner.locator("[data-planner-count]")).toHaveText("Step 1 of 4");
    await planner.getByText("U-shaped").click();
    await planner.locator("[data-planner-next]").click();
    await expect(planner.locator("[data-planner-count]")).toHaveText("Step 2 of 4");
    await planner.getByText("Walnut", { exact: true }).click();
    await planner.locator("[data-planner-next]").click();
    await expect(planner.locator("[data-planner-count]")).toHaveText("Step 3 of 4");
    await planner.getByText("Marble", { exact: true }).click();
    await planner.locator("[data-planner-next]").click();
    await expect(planner.locator("[data-planner-count]")).toHaveText("Step 4 of 4");

    await planner.locator('[data-open-quote-with-plan="designer"]').click();

    // Inside Quote Modal: verify 3D plan summary banner is attached!
    const modal = page.locator("[data-quote-modal]");
    await expect(modal).toBeVisible();
    await expect(modal.getByText(/U-shaped kitchen, walnut cabinets, marble countertop/i)).toBeVisible();

    // Step 1 validation & selection
    await modal.getByRole("button", { name: "Continue to Project Details" }).click();
    await expect(
      modal.getByText(/Please complete the required project selections/i),
    ).toBeVisible();

    await modal.locator('[data-project-option="kitchen"]').click();
    await modal.locator('[data-property-option="house"]').click();
    await modal.getByRole("button", { name: "Continue to Project Details" }).click();

    // Step 2: Select Budget + Timeline, verify Back/Next state preservation
    await modal.locator('[data-budget-option="$5,000–$15,000"]').click();
    await modal.locator('[data-timeline-option="immediately"]').click();
    await modal.getByRole("button", { name: "Back" }).click();
    await expect(modal.locator('[data-project-option="kitchen"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await modal.getByRole("button", { name: "Continue to Project Details" }).click();
    await modal.getByRole("button", { name: "Continue to Location" }).click();

    // STEP 2 & 3: No street address field; typing ZIP 80102 auto-fills "Bennett, Colorado"
    await expect(modal.locator('input[name="streetAddress"]')).toHaveCount(0);
    await modal.locator("#zipCode").fill("80102");
    await expect(modal.locator("#city")).toHaveValue("Bennett, Colorado", { timeout: 10000 });
    await modal.getByRole("button", { name: "Continue to Contact Info" }).click();

    // STEP 1 & 4: Consent MUST be unticked by default; WhatsApp opt-in checkbox under phone
    await expect(modal.locator("#emailConsent")).not.toBeChecked();
    await expect(modal.locator("#whatsappOptIn")).not.toBeChecked();
    await expect(
      modal.getByText(
        "I agree that Oakline Kitchen & Bath may contact me by phone, text, email or WhatsApp about my request. Message and data rates may apply. Reply STOP to opt out.",
      ),
    ).toBeVisible();

    await modal.locator("#fullName").fill("Taylor Anderson");
    await modal.locator("#email").fill(testEmail);
    await modal.locator("#phone").fill("(512) 555-0166");
    await modal.locator("#projectDescription").fill("Looking forward to reviewing walnut samples.");

    // Submitting without ticking consent MUST fail cleanly
    await modal.getByRole("button", { name: "Request My Free Design Visit" }).click();
    await expect(modal.getByText(/Please tick the consent box/i).first()).toBeVisible();

    // Tick WhatsApp choice + consent, then submit
    await modal.locator("#whatsappOptIn").check();
    await modal.locator("#emailConsent").check();
    await modal.getByRole("button", { name: "Request My Free Design Visit" }).click();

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
    await expect(
      page.getByRole("heading", { name: "Ready to pick a time on our calendar?" }),
    ).toHaveCount(0);

    const thankYouCal = page.locator('[data-cal-booking-cta="thank-you"]');
    const calHref = await thankYouCal.getAttribute("href");
    expect(calHref).toContain("/book?");
    expect(calHref).toContain("name=Taylor+Anderson");
    expect(calHref).toContain(`email=${encodeURIComponent(testEmail)}`);

    // STEP 7: Admin sign-in -> verify 3D plan saved, Bennett CO 80102, WhatsApp opt-in, 10m reminder, Mark as contacted, Booked + 24h/2h reminders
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
    await expect(page.getByText(/3D Kitchen Plan:/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /owner notification/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /customer confirmation/i })).toBeVisible();

    await page.getByRole("button", { name: "Demo: Trigger 10m Reminder" }).click();
    await expect(
      page.getByText(/10-minute uncontacted owner reminder email generated and logged/i),
    ).toBeVisible();

    await page.getByRole("button", { name: "Mark as contacted" }).click();
    await expect(page.getByText(/Lead marked as contacted/i)).toBeVisible();

    await page.getByRole("button", { name: "Demo: Trigger Day 1" }).click();
    await expect(page.getByText(/Day 1 follow-up simulated and logged/i)).toBeVisible();

    await page.getByRole("button", { name: "Mark as Booked" }).click();
    await expect(
      page.getByText(/Lead marked as Booked\. 2 pending follow-up\(s\) cancelled automatically\./i),
    ).toBeVisible();
    await expect(page.getByText("24-Hour Reminder")).toBeVisible();
    await expect(page.getByText("2-Hour Reminder")).toBeVisible();
  });

  test("Interactive Booking Calendar (/book): renders month calendar, books slot, and prevents double-booking", async ({
    page,
  }) => {
    const resp = await page.goto("/book");
    expect(resp?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: /Schedule your design visit/i })).toBeVisible();

    // Pick a date ~10 days ahead that is enabled in the calendar grid
    const enabledDates = page.locator("[data-calendar-date]:not([disabled])");
    const dateCount = await enabledDates.count();
    expect(dateCount).toBeGreaterThan(5);
    const chosenDateBtn = enabledDates.nth(Math.min(6, dateCount - 1));
    const chosenDateKey = (await chosenDateBtn.getAttribute("data-calendar-date")) || "";
    await chosenDateBtn.click();

    // Wait for available time slots to load and select an open slot
    const openSlot = page.locator("[data-booking-slot]:not([disabled])").first();
    await expect(openSlot).toBeVisible({ timeout: 10000 });
    const chosenSlotTime = (await openSlot.getAttribute("data-booking-slot")) || "";
    await openSlot.click();

    // Fill details including required Street address for the visit
    const uniqueSuffix = Date.now();
    await page.fill("#book-fullName", "Morgan Vance");
    await page.fill("#book-phone", "(512) 555-0177");
    await page.fill("#book-email", `morgan.vance.${uniqueSuffix}@example.com`);
    await page.fill("#book-streetAddress", "1420 Barton Springs Rd, Austin, TX 78704");
    await page.fill("#book-notes", "Please bring walnut and travertine samples.");

    await page.locator("[data-confirm-booking-btn]").click();

    // Verify confirmation view + Add to Calendar (.ics) button
    await expect(page.locator("[data-booking-confirmed]")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/You're booked, Morgan/i)).toBeVisible();
    await expect(page.getByText("1420 Barton Springs Rd, Austin, TX 78704")).toBeVisible();
    await expect(page.locator("[data-download-ics]")).toBeVisible();

    // Reload /book on the same date and verify that slot is now marked Booked (disabled)
    await page.goto("/book");
    const sameDateBtn = page.locator(`[data-calendar-date="${chosenDateKey}"]`);
    if (await sameDateBtn.isVisible()) {
      await sameDateBtn.click();
      await expect(page.locator(`[data-booking-slot="${chosenSlotTime}"]`)).toBeDisabled({
        timeout: 10000,
      });
    }
  });

  test("Legacy /v2 route cleanly redirects to unified root /", async ({ page }) => {
    await page.goto("/v2");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: /A kitchen built around how you/i })).toBeVisible();
  });

  test("Mobile phone viewport (390x844): zero horizontal overflow on / and /quote + full submission", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    await page.goto("/");
    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(homeOverflow).toBeLessThanOrEqual(2);

    const uniqueSuffix = Date.now();
    const mobileEmail = `jordan.bennett.${uniqueSuffix}@example.com`;

    await page.goto("/quote");
    const quoteOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(quoteOverflow).toBeLessThanOrEqual(2);

    await page.locator('[data-project-option="kitchen"]').click();
    await page.locator('[data-property-option="house"]').click();
    await page.getByRole("button", { name: "Continue to Project Details" }).click();

    await page.locator('[data-budget-option="$5,000–$15,000"]').click();
    await page.locator('[data-timeline-option="immediately"]').click();
    await page.getByRole("button", { name: "Continue to Location" }).click();

    await page.fill("#zipCode", "80102");
    await expect(page.locator("#city")).toHaveValue("Bennett, Colorado", { timeout: 10000 });
    await page.getByRole("button", { name: "Continue to Contact Info" }).click();

    await expect(page.locator("#emailConsent")).not.toBeChecked();
    await page.fill("#fullName", "Jordan Bennett");
    await page.fill("#email", mobileEmail);
    await page.fill("#phone", "(303) 555-0188");
    await page.locator("#whatsappOptIn").check();
    await page.locator("#emailConsent").check();
    await page.getByRole("button", { name: "Request My Free Design Visit" }).click();

    await page.waitForURL(/\/thank-you\?leadId=/);
    await expect(
      page.getByRole("heading", { name: "Thank You! Your Project Request Has Been Received." }),
    ).toBeVisible();

    await context.close();
  });

  test("Multi-device responsive layout audit (iPhone SE, iPhone, iPad, MacBook 13/14, Desktop 1080p): zero overflow, zero header overlap, zero button wrap, 16px touch inputs", async ({
    browser,
  }) => {
    const viewports = [
      { name: "mobile-se-375", width: 375, height: 667, touch: true },
      { name: "mobile-iphone-390", width: 390, height: 844, touch: true },
      { name: "tablet-ipad-768", width: 768, height: 1024, touch: true },
      { name: "mac-13-1280", width: 1280, height: 800, touch: false },
      { name: "mac-14-1440", width: 1440, height: 900, touch: false },
      { name: "desktop-1920", width: 1920, height: 1080, touch: false },
    ];
    const routes = ["/", "/book", "/quote", "/thank-you"];

    for (const vp of viewports) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();

      for (const route of routes) {
        await page.goto(route, { waitUntil: "networkidle" });
        const check = await page.evaluate((isTouchViewport) => {
          const overflow = document.documentElement.scrollWidth - window.innerWidth;
          const header = document.querySelector("header");
          const headerRect = header ? header.getBoundingClientRect() : null;
          const storyFrame = document.querySelector("[data-story-frame]");
          const frameRect = storyFrame ? storyFrame.getBoundingClientRect() : null;
          const storyChapters = document.querySelector("[data-chapters]");
          const chaptersRect = storyChapters ? storyChapters.getBoundingClientRect() : null;

          const headerControls = Array.from(document.querySelectorAll("header a, header button"))
            .filter((el) => (el as HTMLElement).offsetParent !== null)
            .map((el) => {
              const r = el.getBoundingClientRect();
              return {
                text: (el.textContent || "").trim(),
                height: Math.round(r.height),
                right: Math.round(r.right),
              };
            });

          const smallInputs = isTouchViewport
            ? Array.from(document.querySelectorAll("input, select, textarea"))
                .filter((el) => {
                  const htmlEl = el as HTMLInputElement;
                  return (
                    htmlEl.offsetParent !== null &&
                    !["checkbox", "radio", "range", "hidden"].includes(htmlEl.type)
                  );
                })
                .map((el) => parseFloat(getComputedStyle(el).fontSize))
                .filter((fs) => fs < 16).length
            : 0;

          return {
            overflow,
            frameOverlapHeader:
              Boolean(headerRect && frameRect && window.innerWidth < 768) &&
              (frameRect?.top ?? 999) < (headerRect?.bottom ?? 0),
            chaptersOverlapHeader:
              Boolean(headerRect && chaptersRect) &&
              (chaptersRect?.top ?? 999) < (headerRect?.bottom ?? 0),
            wrappedHeaderItems: headerControls
              .filter((c) => c.height > 50)
              .map((c) => `${c.text} (${c.height}px)`),
            clippedHeaderItems: headerControls
              .filter((c) => c.right > window.innerWidth + 1)
              .map((c) => c.text),
            smallInputs,
          };
        }, vp.touch);

        expect(check.overflow, `${vp.name} ${route} horizontal overflow`).toBeLessThanOrEqual(2);
        expect(check.frameOverlapHeader, `${vp.name} ${route} hero frame overlapped header`).toBe(false);
        expect(check.chaptersOverlapHeader, `${vp.name} ${route} story chapter overlapped header`).toBe(false);
        expect(check.wrappedHeaderItems, `${vp.name} ${route} wrapped header controls`).toEqual([]);
        expect(check.clippedHeaderItems, `${vp.name} ${route} clipped header controls`).toEqual([]);
        expect(check.smallInputs, `${vp.name} ${route} sub-16px inputs causing iOS zoom`).toBe(0);
      }

      await context.close();
    }
  });
});
