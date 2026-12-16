/**
 * Configurable Per-Tenant Outbound Webhook Delivery (Zapier-ready).
 *
 * Security & Reliability:
 *  - Enforces HTTPS-only + anti-SSRF hostname/IP/DNS validation before every request.
 *  - Attaches stable `X-Oakline-Idempotency-Key` so Zapier / downstream CRMs can dedupe safely.
 *  - Signs payloads with per-tenant HMAC-SHA256 (`X-Oakline-Signature-256`) when a secret is set.
 *  - Enforces strict 10-second timeout and logs HTTP status + truncated response snippet.
 */

import crypto from "crypto";
import type { Lead, Tenant } from "@prisma/client";
import { assertSafeExternalWebhookUrl } from "@/lib/integrations/url-safety";
import { PROJECT_TYPE_LABELS, PROPERTY_TYPE_LABELS, TIMELINE_LABELS } from "@/lib/validation";

export interface OutboundLeadWebhookPayload {
  event: "lead.created" | "lead.test";
  idempotencyKey: string;
  leadId: string;
  tenant: {
    id: string;
    slug: string;
    name: string;
  };
  customer: {
    fullName: string;
    email: string;
    phone: string;
    zipCode: string;
  };
  project: {
    projectType: string;
    projectTypeLabel: string;
    propertyType: string;
    propertyTypeLabel: string;
    budget: string;
    projectTimeline: string;
    projectTimelineLabel: string;
    projectDescription: string;
  };
  status: {
    bookingStatus: string;
    followUpStatus: string;
  };
  attribution: {
    source: string;
    utmSource: string | null;
    utmMedium: string | null;
    utmCampaign: string | null;
    landingPageUrl: string | null;
    referrer: string | null;
  };
  submittedAt: string;
}

export interface WebhookDeliveryResult {
  success: boolean;
  httpStatus?: number;
  responseSnippet?: string;
  errorMessage?: string;
}

type FetchLike = typeof fetch;

export function signOutboundWebhookPayload(rawBody: string, secret: string): string {
  return `sha256=${crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;
}

export function buildOutboundLeadWebhookPayload(params: {
  lead: Pick<
    Lead,
    | "id"
    | "fullName"
    | "email"
    | "phone"
    | "zipCode"
    | "projectType"
    | "propertyType"
    | "budget"
    | "projectTimeline"
    | "projectDescription"
    | "bookingStatus"
    | "followUpStatus"
    | "utmSource"
    | "utmMedium"
    | "utmCampaign"
    | "landingPageUrl"
    | "referrer"
    | "createdAt"
  >;
  tenant: Pick<Tenant, "id" | "slug" | "name">;
  idempotencyKey: string;
  event?: "lead.created" | "lead.test";
}): OutboundLeadWebhookPayload {
  const { lead, tenant } = params;
  return {
    event: params.event ?? "lead.created",
    idempotencyKey: params.idempotencyKey,
    leadId: lead.id,
    tenant: {
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
    },
    customer: {
      fullName: lead.fullName,
      email: lead.email,
      phone: lead.phone,
      zipCode: lead.zipCode,
    },
    project: {
      projectType: lead.projectType,
      projectTypeLabel:
        PROJECT_TYPE_LABELS[lead.projectType as keyof typeof PROJECT_TYPE_LABELS] ||
        lead.projectType,
      propertyType: lead.propertyType,
      propertyTypeLabel:
        PROPERTY_TYPE_LABELS[lead.propertyType as keyof typeof PROPERTY_TYPE_LABELS] ||
        lead.propertyType,
      budget: lead.budget,
      projectTimeline: lead.projectTimeline,
      projectTimelineLabel:
        TIMELINE_LABELS[lead.projectTimeline as keyof typeof TIMELINE_LABELS] ||
        lead.projectTimeline,
      projectDescription: lead.projectDescription,
    },
    status: {
      bookingStatus: lead.bookingStatus,
      followUpStatus: lead.followUpStatus,
    },
    attribution: {
      source: lead.utmSource || "quote_funnel",
      utmSource: lead.utmSource,
      utmMedium: lead.utmMedium,
      utmCampaign: lead.utmCampaign,
      landingPageUrl: lead.landingPageUrl,
      referrer: lead.referrer,
    },
    submittedAt: lead.createdAt.toISOString(),
  };
}

export async function deliverWebhookRequest(params: {
  webhookUrl: string;
  webhookSecret?: string | null;
  payload: OutboundLeadWebhookPayload;
  fetchImpl?: FetchLike;
  skipDnsLookup?: boolean;
}): Promise<WebhookDeliveryResult> {
  const fetchImpl = params.fetchImpl ?? fetch;

  let safeUrl: string;
  try {
    safeUrl = await assertSafeExternalWebhookUrl(params.webhookUrl, {
      skipDnsLookup: params.skipDnsLookup,
    });
  } catch (err) {
    return {
      success: false,
      errorMessage: err instanceof Error ? err.message : "Blocked unsafe webhook URL.",
    };
  }

  const rawBody = JSON.stringify(params.payload);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "OaklineQuoteFunnel-Webhook/1.0",
    "X-Oakline-Event": params.payload.event,
    "X-Oakline-Idempotency-Key": params.payload.idempotencyKey,
    "X-Oakline-Timestamp": timestamp,
  };

  if (params.webhookSecret && params.webhookSecret.trim().length > 0) {
    headers["X-Oakline-Signature-256"] = signOutboundWebhookPayload(
      rawBody,
      params.webhookSecret.trim(),
    );
  }

  try {
    const response = await fetchImpl(safeUrl, {
      method: "POST",
      headers,
      body: rawBody,
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });

    const snippet = (await response.text()).slice(0, 500);
    if (!response.ok) {
      return {
        success: false,
        httpStatus: response.status,
        responseSnippet: snippet,
        errorMessage: `Webhook endpoint returned HTTP ${response.status}.`,
      };
    }

    return {
      success: true,
      httpStatus: response.status,
      responseSnippet: snippet || "OK",
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: err instanceof Error ? err.message : "Webhook HTTP request failed.",
    };
  }
}

export async function sendTestWebhook(params: {
  tenant: Pick<Tenant, "id" | "slug" | "name">;
  webhookUrl: string;
  webhookSecret?: string | null;
  fetchImpl?: FetchLike;
  skipDnsLookup?: boolean;
}): Promise<WebhookDeliveryResult> {
  const now = new Date();
  const testId = `test_${crypto.randomBytes(6).toString("hex")}`;
  const payload = buildOutboundLeadWebhookPayload({
    tenant: params.tenant,
    idempotencyKey: `webhook:test:${params.tenant.id}:${testId}`,
    event: "lead.test",
    lead: {
      id: testId,
      fullName: "Test Homeowner (Webhook Check)",
      email: "webhook-test@example.com",
      phone: "(512) 555-0100",
      zipCode: "78704",
      projectType: "kitchen",
      propertyType: "single_family",
      budget: "$30,000–$50,000",
      projectTimeline: "1_3_months",
      projectDescription: "Automated webhook connectivity test from Oakline Quote Funnel admin settings.",
      bookingStatus: "not_booked",
      followUpStatus: "pending",
      utmSource: "admin_webhook_test",
      utmMedium: "test",
      utmCampaign: "connection_check",
      landingPageUrl: null,
      referrer: null,
      createdAt: now,
    },
  });

  return deliverWebhookRequest({
    webhookUrl: params.webhookUrl,
    webhookSecret: params.webhookSecret,
    payload,
    fetchImpl: params.fetchImpl,
    skipDnsLookup: params.skipDnsLookup,
  });
}
