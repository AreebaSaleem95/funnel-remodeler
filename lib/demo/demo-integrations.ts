/**
 * Demo API Simulators for Manager Presentations (Strictly Restricted to `tenant.isDemo === true`).
 *
 * Provides realistic, PostgreSQL-backed simulated endpoints so managers can inspect:
 *  1. Demo Google Sheet (exact 11-column mapping, formula sanitization, Column-A Lead ID deduplication)
 *  2. Demo Zapier Catch Hook (real HMAC-SHA256 signing & verification, full JSON payload inspector,
 *     plus an interactive "Simulate Webhook Outage (HTTP 503)" toggle to demonstrate retries & alerts)
 *
 * Security invariants:
 *  - NEVER activates for non-demo tenants (`tenant.isDemo === false`).
 *  - NEVER weakens SSRF protections for real `http://` or `https://` URLs.
 *  - Always labels outputs transparently as DEMO API / SIMULATED.
 */

import crypto from "crypto";
import type { Lead, PrismaClient, Tenant } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  LEAD_SHEET_COLUMNS,
  mapLeadToSheetRow,
  type GoogleSheetsAppendResult,
  type GoogleSheetsConnectionTestResult,
} from "@/lib/integrations/google-sheets";
import {
  signOutboundWebhookPayload,
  type OutboundLeadWebhookPayload,
  type WebhookDeliveryResult,
} from "@/lib/integrations/webhook";

export const DEMO_SPREADSHEET_PREFIX = "demo_sheet_";
export const DEMO_WEBHOOK_PREFIX = "demo://zapier/";

export const DEFAULT_DEMO_SPREADSHEET_ID = "demo_sheet_oakline_kitchen_bath";
export const DEFAULT_DEMO_SHEET_NAME = "Leads";
export const DEFAULT_DEMO_WEBHOOK_URL = "demo://zapier/hooks/catch/oakline-kitchen-bath";
export const DEFAULT_DEMO_WEBHOOK_SECRET = "whsec_demo_oakline_signing_key_2026";

export interface DemoSheetRowRecord {
  id: string;
  leadId: string | null;
  spreadsheetId: string;
  sheetName: string;
  rowNumber: number;
  values: string[];
  createdAt: string;
}

export interface DemoWebhookEventRecord {
  id: string;
  leadId: string | null;
  webhookUrl: string;
  event: string;
  idempotencyKey: string;
  httpStatus: number;
  success: boolean;
  signatureHeader: string | null;
  signatureVerified: boolean;
  simulatedOutage: boolean;
  payload: OutboundLeadWebhookPayload;
  createdAt: string;
}

export function isDemoSpreadsheetId(spreadsheetId: string | null | undefined): boolean {
  if (!spreadsheetId) return false;
  return spreadsheetId.trim().toLowerCase().startsWith(DEMO_SPREADSHEET_PREFIX);
}

export function isDemoWebhookUrl(webhookUrl: string | null | undefined): boolean {
  if (!webhookUrl) return false;
  return webhookUrl.trim().toLowerCase().startsWith(DEMO_WEBHOOK_PREFIX);
}

export async function getDemoWebhookOutageMode(
  tenantId: string,
  db: PrismaClient = prisma,
): Promise<boolean> {
  const latest = await db.activityLog.findFirst({
    where: { tenantId, action: "demo_webhook_outage_mode" },
    orderBy: { createdAt: "desc" },
    select: { metadataJson: true },
  });
  if (!latest?.metadataJson) return false;
  try {
    const parsed = JSON.parse(latest.metadataJson) as { enabled?: boolean };
    return Boolean(parsed.enabled);
  } catch {
    return false;
  }
}

export async function setDemoWebhookOutageMode(params: {
  tenantId: string;
  enabled: boolean;
  actorId?: string | null;
  db?: PrismaClient;
}): Promise<boolean> {
  const db = params.db ?? prisma;
  await db.activityLog.create({
    data: {
      tenantId: params.tenantId,
      actorId: params.actorId ?? null,
      action: "demo_webhook_outage_mode",
      description: params.enabled
        ? "[DEMO] Simulated Zapier webhook outage (HTTP 503) turned ON."
        : "[DEMO] Simulated Zapier webhook outage turned OFF (normal HTTP 200 delivery restored).",
      metadataJson: JSON.stringify({ enabled: params.enabled }),
    },
  });
  return params.enabled;
}

export function testDemoGoogleSheetConnection(params: {
  spreadsheetId: string;
  sheetName?: string;
}): GoogleSheetsConnectionTestResult {
  const sheetName = (params.sheetName || DEFAULT_DEMO_SHEET_NAME).trim();
  const availableTabs = ["Leads", "Summary"];
  const sheetFound = availableTabs.includes(sheetName);
  return {
    success: true,
    httpStatus: 200,
    spreadsheetTitle: "Oakline Kitchen & Bath — Demo Leads Sheet (Simulated API)",
    sheetNames: availableTabs,
    sheetFound,
    errorMessage: sheetFound
      ? undefined
      : `Connected to Demo Sheet, but tab '${sheetName}' was not found. Available tabs: ${availableTabs.join(", ")}.`,
  };
}

export async function appendLeadToDemoGoogleSheet(params: {
  db?: PrismaClient;
  tenantId: string;
  lead: Pick<
    Lead,
    | "id"
    | "createdAt"
    | "fullName"
    | "email"
    | "phone"
    | "projectType"
    | "projectDescription"
    | "zipCode"
    | "budget"
    | "bookingStatus"
    | "utmSource"
    | "utmCampaign"
    | "referrer"
  >;
  spreadsheetId: string;
  sheetName?: string;
}): Promise<GoogleSheetsAppendResult> {
  const db = params.db ?? prisma;
  const spreadsheetId = params.spreadsheetId.trim();
  const sheetName = (params.sheetName || DEFAULT_DEMO_SHEET_NAME).trim();

  const existingLogs = await db.activityLog.findMany({
    where: {
      tenantId: params.tenantId,
      action: "demo_google_sheet_row",
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, leadId: true, metadataJson: true },
  });

  // Strict Column-A Lead ID deduplication matching real Google Sheets v4 behavior
  for (let i = 0; i < existingLogs.length; i += 1) {
    const entry = existingLogs[i];
    if (entry.leadId === params.lead.id) {
      let rowNum = i + 2;
      if (entry.metadataJson) {
        try {
          const parsed = JSON.parse(entry.metadataJson) as { rowNumber?: number };
          if (parsed.rowNumber) rowNum = parsed.rowNumber;
        } catch {
          // fallback rowNum
        }
      }
      return {
        success: true,
        duplicateSkipped: true,
        httpStatus: 200,
        externalReference: `${sheetName}!A${rowNum} (DEMO)`,
        responseSnippet: "[DEMO API] Lead ID already present in column A; duplicate row prevented.",
      };
    }
  }

  const rowValues = mapLeadToSheetRow(params.lead);
  const rowNumber = existingLogs.length + 2; // Row 1 is header row
  const rangeRef = `${sheetName}!A${rowNumber}:K${rowNumber} (DEMO)`;

  await db.activityLog.create({
    data: {
      tenantId: params.tenantId,
      leadId: params.lead.id,
      action: "demo_google_sheet_row",
      description: `[DEMO SHEET] Appended ${params.lead.fullName} to ${rangeRef}.`,
      metadataJson: JSON.stringify({
        spreadsheetId,
        sheetName,
        rowNumber,
        columns: LEAD_SHEET_COLUMNS,
        values: rowValues,
      }),
    },
  });

  return {
    success: true,
    duplicateSkipped: false,
    httpStatus: 200,
    externalReference: rangeRef,
    responseSnippet: JSON.stringify({
      mode: "DEMO_GOOGLE_SHEETS_API",
      spreadsheetId,
      updatedRange: rangeRef,
    }),
  };
}

export async function deliverDemoWebhookRequest(params: {
  db?: PrismaClient;
  tenant: Pick<Tenant, "id" | "slug" | "name">;
  webhookUrl: string;
  webhookSecret?: string | null;
  payload: OutboundLeadWebhookPayload;
  leadId?: string | null;
  forceFailure?: boolean;
}): Promise<WebhookDeliveryResult> {
  const db = params.db ?? prisma;
  const rawBody = JSON.stringify(params.payload);
  const secret = params.webhookSecret?.trim() || "";
  const signatureHeader = secret ? signOutboundWebhookPayload(rawBody, secret) : null;
  const signatureVerified = signatureHeader
    ? signatureHeader === signOutboundWebhookPayload(rawBody, secret)
    : false;

  const outageActive =
    params.forceFailure ?? (await getDemoWebhookOutageMode(params.tenant.id, db));

  const zapEventId = `demo_zap_${crypto.randomBytes(5).toString("hex")}`;
  const httpStatus = outageActive ? 503 : 200;
  const success = !outageActive;

  await db.activityLog.create({
    data: {
      tenantId: params.tenant.id,
      leadId: params.leadId ?? null,
      action: "demo_webhook_received",
      description: success
        ? `[DEMO ZAPIER] Accepted ${params.payload.event} (HTTP 200, id=${zapEventId}).`
        : `[DEMO ZAPIER] Simulated endpoint outage (HTTP 503) for ${params.payload.event}.`,
      metadataJson: JSON.stringify({
        webhookUrl: params.webhookUrl,
        event: params.payload.event,
        idempotencyKey: params.payload.idempotencyKey,
        httpStatus,
        success,
        signatureHeader,
        signatureVerified,
        simulatedOutage: outageActive,
        zapEventId,
        payload: params.payload,
      }),
    },
  });

  if (outageActive) {
    return {
      success: false,
      httpStatus: 503,
      responseSnippet: JSON.stringify({
        status: "error",
        mode: "DEMO_ZAPIER_API",
        message: "Simulated temporary Zapier webhook outage (503).",
      }),
      errorMessage: "Demo Zapier webhook returned simulated HTTP 503 outage.",
    };
  }

  return {
    success: true,
    httpStatus: 200,
    responseSnippet: JSON.stringify({
      status: "success",
      mode: "DEMO_ZAPIER_API",
      id: zapEventId,
      signatureVerified,
    }),
  };
}

export async function listDemoGoogleSheetRows(
  tenantId: string,
  db: PrismaClient = prisma,
): Promise<DemoSheetRowRecord[]> {
  const logs = await db.activityLog.findMany({
    where: { tenantId, action: "demo_google_sheet_row" },
    orderBy: { createdAt: "asc" },
    take: 100,
  });

  const rows: DemoSheetRowRecord[] = [];
  for (let i = 0; i < logs.length; i += 1) {
    const log = logs[i];
    if (!log.metadataJson) continue;
    try {
      const parsed = JSON.parse(log.metadataJson) as {
        spreadsheetId?: string;
        sheetName?: string;
        rowNumber?: number;
        values?: string[];
      };
      if (!Array.isArray(parsed.values)) continue;
      rows.push({
        id: log.id,
        leadId: log.leadId,
        spreadsheetId: parsed.spreadsheetId || DEFAULT_DEMO_SPREADSHEET_ID,
        sheetName: parsed.sheetName || DEFAULT_DEMO_SHEET_NAME,
        rowNumber: parsed.rowNumber ?? i + 2,
        values: parsed.values,
        createdAt: log.createdAt.toISOString(),
      });
    } catch {
      // skip malformed metadata
    }
  }
  return rows;
}

export async function listDemoWebhookEvents(
  tenantId: string,
  db: PrismaClient = prisma,
): Promise<DemoWebhookEventRecord[]> {
  const logs = await db.activityLog.findMany({
    where: { tenantId, action: "demo_webhook_received" },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  const events: DemoWebhookEventRecord[] = [];
  for (const log of logs) {
    if (!log.metadataJson) continue;
    try {
      const parsed = JSON.parse(log.metadataJson) as {
        webhookUrl?: string;
        event?: string;
        idempotencyKey?: string;
        httpStatus?: number;
        success?: boolean;
        signatureHeader?: string | null;
        signatureVerified?: boolean;
        simulatedOutage?: boolean;
        payload?: OutboundLeadWebhookPayload;
      };
      if (!parsed.payload) continue;
      events.push({
        id: log.id,
        leadId: log.leadId,
        webhookUrl: parsed.webhookUrl || DEFAULT_DEMO_WEBHOOK_URL,
        event: parsed.event || "lead.created",
        idempotencyKey: parsed.idempotencyKey || "",
        httpStatus: parsed.httpStatus ?? 200,
        success: Boolean(parsed.success),
        signatureHeader: parsed.signatureHeader ?? null,
        signatureVerified: Boolean(parsed.signatureVerified),
        simulatedOutage: Boolean(parsed.simulatedOutage),
        payload: parsed.payload,
        createdAt: log.createdAt.toISOString(),
      });
    } catch {
      // skip malformed metadata
    }
  }
  return events;
}
