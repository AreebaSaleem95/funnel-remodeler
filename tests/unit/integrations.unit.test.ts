import {
  appendLeadToGoogleSheet,
  isValidSpreadsheetId,
  LEAD_SHEET_COLUMNS,
  mapLeadToSheetRow,
  sanitizeSpreadsheetCell,
} from "@/lib/integrations/google-sheets";
import {
  assertSafeExternalWebhookUrl,
  isPrivateOrReservedIp,
  validateWebhookUrlSyntax,
} from "@/lib/integrations/url-safety";
import {
  buildOutboundLeadWebhookPayload,
  deliverWebhookRequest,
  signOutboundWebhookPayload,
} from "@/lib/integrations/webhook";

describe("Integrations Unit Tests — URL Safety, Google Sheets & Webhooks", () => {
  describe("Webhook URL validation & SSRF protection", () => {
    it("allows standard HTTPS Zapier webhook URLs", async () => {
      const url = "https://hooks.zapier.com/hooks/catch/123456/abcdef/";
      const syntax = validateWebhookUrlSyntax(url);
      expect(syntax.valid).toBe(true);
      expect(syntax.normalizedUrl).toBe(url);

      const safe = await assertSafeExternalWebhookUrl(url, { skipDnsLookup: true });
      expect(safe).toBe(url);
    });

    it("rejects HTTP, localhost, private IPv4/IPv6, cloud metadata, and embedded credentials", async () => {
      const blocked = [
        "http://hooks.zapier.com/hooks/catch/123/abc",
        "https://localhost/webhook",
        "https://127.0.0.1/webhook",
        "https://10.0.0.5/webhook",
        "https://172.16.0.10/webhook",
        "https://192.168.1.50/webhook",
        "https://169.254.169.254/latest/meta-data/",
        "https://[::1]/webhook",
        "https://[fc00::1]/webhook",
        "https://internal.service.local/hook",
        "https://metadata.google.internal/computeMetadata/v1/",
        "https://user:pass@hooks.zapier.com/hooks/catch/1/2",
        "https://hooks.zapier.com:8443/hooks/catch/1/2",
      ];

      for (const badUrl of blocked) {
        const res = validateWebhookUrlSyntax(badUrl);
        expect(res.valid).toBe(false);
        await expect(
          assertSafeExternalWebhookUrl(badUrl, { skipDnsLookup: true }),
        ).rejects.toThrow();
      }
    });

    it("detects private vs public IP addresses accurately", () => {
      expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
      expect(isPrivateOrReservedIp("10.20.30.40")).toBe(true);
      expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
      expect(isPrivateOrReservedIp("192.168.0.1")).toBe(true);
      expect(isPrivateOrReservedIp("::1")).toBe(true);
      expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
      expect(isPrivateOrReservedIp("fc00::1234")).toBe(true);
      expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);
      expect(isPrivateOrReservedIp("54.86.9.50")).toBe(false);
    });
  });

  describe("Google Sheets mapping, sanitization & duplicate-row prevention", () => {
    const sampleLead = {
      id: "lead_sheet_001",
      createdAt: new Date("2026-12-15T10:30:00.000Z"),
      fullName: "=cmd|' /C calc'!A0",
      email: "jane.doe@example.com",
      phone: "+15125550199",
      projectType: "kitchen",
      projectDescription: "@SUM(A1:A10) Custom white oak cabinets and quartz counters.",
      zipCode: "78704",
      budget: "$30,000–$50,000",
      bookingStatus: "not_booked",
      utmSource: "google",
      utmCampaign: "austin-kitchen",
      referrer: null,
    };

    it("validates spreadsheet IDs properly", () => {
      expect(isValidSpreadsheetId("1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms")).toBe(true);
      expect(isValidSpreadsheetId("short")).toBe(false);
      expect(isValidSpreadsheetId("invalid/path/../../etc")).toBe(false);
    });

    it("neutralizes spreadsheet formula prefixes and maps all 11 columns in order", () => {
      expect(LEAD_SHEET_COLUMNS).toHaveLength(11);
      expect(sanitizeSpreadsheetCell("=HYPERLINK(\"http://evil\")")).toBe("'=HYPERLINK(\"http://evil\")");
      expect(sanitizeSpreadsheetCell("+15125550199")).toBe("'+15125550199");
      expect(sanitizeSpreadsheetCell("-100")).toBe("'-100");
      expect(sanitizeSpreadsheetCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
      expect(sanitizeSpreadsheetCell("Sarah Jenkins")).toBe("Sarah Jenkins");

      const row = mapLeadToSheetRow(sampleLead);
      expect(row).toHaveLength(11);
      expect(row[0]).toBe("lead_sheet_001");
      expect(row[1]).toBe("2026-12-15T10:30:00.000Z");
      expect(row[2]).toBe("'=cmd|' /C calc'!A0");
      expect(row[3]).toBe("jane.doe@example.com");
      expect(row[4]).toBe("'+15125550199");
      expect(row[5]).toBe("Kitchen Remodeling");
      expect(row[6].startsWith("'@SUM")).toBe(true);
      expect(row[7]).toBe("78704");
      expect(row[8]).toBe("$30,000–$50,000");
      expect(row[9]).toBe("not_booked");
      expect(row[10]).toBe("google / austin-kitchen");
    });

    it("appends header + lead row on an empty sheet and skips duplicate Lead ID on retry", async () => {
      const sheetRows: string[][] = [];
      let appendCalls = 0;

      const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        if (init?.method === "GET" && url.includes("/values/")) {
          const colA = sheetRows.map((r) => [r[0]]);
          return new Response(JSON.stringify({ values: colA }), { status: 200 });
        }
        if (init?.method === "POST" && url.includes(":append")) {
          appendCalls += 1;
          const body = JSON.parse(String(init.body)) as { values: string[][] };
          const startRow = sheetRows.length + 1;
          sheetRows.push(...body.values);
          const endRow = sheetRows.length;
          return new Response(
            JSON.stringify({ updates: { updatedRange: `Leads!A${startRow}:K${endRow}` } }),
            { status: 200 },
          );
        }
        return new Response("Not Found", { status: 404 });
      }) as typeof fetch;

      const spreadsheetId = "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms";

      // First append writes headers + lead row
      const first = await appendLeadToGoogleSheet({
        lead: sampleLead,
        spreadsheetId,
        sheetName: "Leads",
        fetchImpl: mockFetch,
        accessTokenOverride: "mock_google_access_token",
      });
      expect(first.success).toBe(true);
      expect(first.duplicateSkipped).toBe(false);
      expect(first.externalReference).toBe("Leads!A1:K2");
      expect(sheetRows).toHaveLength(2);
      expect(sheetRows[0]).toEqual([...LEAD_SHEET_COLUMNS]);
      expect(sheetRows[1][0]).toBe("lead_sheet_001");
      expect(appendCalls).toBe(1);

      // Second append (retry) sees Lead ID in column A and skips without writing a duplicate
      const second = await appendLeadToGoogleSheet({
        lead: sampleLead,
        spreadsheetId,
        sheetName: "Leads",
        fetchImpl: mockFetch,
        accessTokenOverride: "mock_google_access_token",
      });
      expect(second.success).toBe(true);
      expect(second.duplicateSkipped).toBe(true);
      expect(sheetRows).toHaveLength(2);
      expect(appendCalls).toBe(1);
    });
  });

  describe("Outbound webhook payload, HMAC signature & HTTP delivery", () => {
    it("signs payloads with HMAC-SHA256 and attaches idempotency + signature headers", async () => {
      const captured: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
      const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
        captured.push({
          url: String(input),
          headers: (init?.headers ?? {}) as Record<string, string>,
          body: String(init?.body ?? ""),
        });
        return new Response(JSON.stringify({ status: "accepted" }), { status: 200 });
      }) as typeof fetch;

      const payload = buildOutboundLeadWebhookPayload({
        tenant: { id: "t_1", slug: "oakline-kitchen-bath", name: "Oakline Kitchen & Bath" },
        idempotencyKey: "delivery:t_1:lead_1:webhook",
        lead: {
          id: "lead_1",
          fullName: "Marcus Reed",
          email: "marcus@example.com",
          phone: "(512) 555-0122",
          zipCode: "78704",
          projectType: "bathroom",
          propertyType: "single_family",
          budget: "$15,000–$30,000",
          projectTimeline: "1_3_months",
          projectDescription: "Primary bathroom walk-in shower remodel.",
          bookingStatus: "not_booked",
          followUpStatus: "pending",
          utmSource: "meta",
          utmMedium: "paid_social",
          utmCampaign: "bath-q4",
          landingPageUrl: "https://oakline.example.com/",
          referrer: null,
          createdAt: new Date("2026-12-15T12:00:00.000Z"),
        },
      });

      const res = await deliverWebhookRequest({
        webhookUrl: "https://hooks.zapier.com/hooks/catch/9999/test123/",
        webhookSecret: "whsec_test_secret_123456",
        payload,
        fetchImpl: mockFetch,
        skipDnsLookup: true,
      });

      expect(res.success).toBe(true);
      expect(res.httpStatus).toBe(200);
      expect(captured).toHaveLength(1);
      expect(captured[0].headers["X-Oakline-Idempotency-Key"]).toBe("delivery:t_1:lead_1:webhook");
      expect(captured[0].headers["X-Oakline-Event"]).toBe("lead.created");
      expect(captured[0].headers["X-Oakline-Signature-256"]).toBe(
        signOutboundWebhookPayload(captured[0].body, "whsec_test_secret_123456"),
      );

      const parsed = JSON.parse(captured[0].body);
      expect(parsed.customer.fullName).toBe("Marcus Reed");
      expect(parsed.project.projectTypeLabel).toBe("Bathroom Remodeling");
      expect(parsed.attribution.utmSource).toBe("meta");
    });

    it("blocks unsafe webhook destinations before issuing any HTTP request", async () => {
      let called = false;
      const mockFetch = (async () => {
        called = true;
        return new Response("OK", { status: 200 });
      }) as typeof fetch;

      const payload = buildOutboundLeadWebhookPayload({
        tenant: { id: "t_1", slug: "oakline-kitchen-bath", name: "Oakline Kitchen & Bath" },
        idempotencyKey: "delivery:t_1:lead_ssrf:webhook",
        lead: {
          id: "lead_ssrf",
          fullName: "Test User",
          email: "test@example.com",
          phone: "(512) 555-0122",
          zipCode: "78704",
          projectType: "kitchen",
          propertyType: "single_family",
          budget: "$30,000–$50,000",
          projectTimeline: "1_3_months",
          projectDescription: "SSRF guard check.",
          bookingStatus: "not_booked",
          followUpStatus: "pending",
          utmSource: null,
          utmMedium: null,
          utmCampaign: null,
          landingPageUrl: null,
          referrer: null,
          createdAt: new Date("2026-12-15T12:00:00.000Z"),
        },
      });

      const res = await deliverWebhookRequest({
        webhookUrl: "https://169.254.169.254/latest/meta-data/",
        payload,
        fetchImpl: mockFetch,
        skipDnsLookup: true,
      });

      expect(res.success).toBe(false);
      expect(res.errorMessage).toContain("private or loopback");
      expect(called).toBe(false);
    });
  });
});
