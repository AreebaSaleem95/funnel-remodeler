/**
 * Google Sheets API v4 Integration (Server-Side Only).
 *
 * Uses a single shared Eta Logics Google Service Account via RS256 OAuth2 JWT.
 * Each remodeling client owns a dedicated Google Sheet shared with the service account email.
 *
 * Idempotency guarantee:
 *   Reads column A (Lead ID) before appending and skips appending if `lead.id` is already present,
 *   ensuring retries never produce duplicate spreadsheet rows.
 */

import crypto from "crypto";
import type { Lead } from "@prisma/client";
import { getAppConfig } from "@/lib/config";
import { PROJECT_TYPE_LABELS } from "@/lib/validation";

const GOOGLE_TOKEN_URI = "https://oauth2.googleapis.com/token";
const GOOGLE_SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";
const GOOGLE_SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

export const LEAD_SHEET_COLUMNS = [
  "Lead ID",
  "Created At",
  "Customer Name",
  "Email",
  "Phone",
  "Project Type",
  "Project Description",
  "ZIP Code",
  "Budget",
  "Booking Status",
  "Lead Source",
] as const;

export interface GoogleServiceAccountCredentials {
  clientEmail: string;
  privateKey: string;
  tokenUri: string;
}

export interface GoogleSheetsStatus {
  configured: boolean;
  serviceAccountEmail: string | null;
}

export interface GoogleSheetsAppendResult {
  success: boolean;
  duplicateSkipped: boolean;
  httpStatus?: number;
  externalReference?: string;
  responseSnippet?: string;
  errorMessage?: string;
}

export interface GoogleSheetsConnectionTestResult {
  success: boolean;
  spreadsheetTitle?: string;
  sheetNames?: string[];
  sheetFound?: boolean;
  httpStatus?: number;
  errorMessage?: string;
}

type FetchLike = typeof fetch;

let cachedToken: { token: string; expiresAtMs: number; email: string } | null = null;

export function parseGoogleServiceAccountCredentials(): GoogleServiceAccountCredentials | null {
  const config = getAppConfig();

  if (config.googleServiceAccountJson) {
    try {
      const raw = config.googleServiceAccountJson.startsWith("{")
        ? config.googleServiceAccountJson
        : Buffer.from(config.googleServiceAccountJson, "base64").toString("utf8");
      const parsed = JSON.parse(raw) as {
        client_email?: string;
        private_key?: string;
        token_uri?: string;
      };
      if (parsed.client_email && parsed.private_key) {
        return {
          clientEmail: parsed.client_email.trim(),
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
          tokenUri: parsed.token_uri || GOOGLE_TOKEN_URI,
        };
      }
    } catch {
      return null;
    }
  }

  if (config.googleServiceAccountEmail && config.googleServiceAccountPrivateKey) {
    return {
      clientEmail: config.googleServiceAccountEmail,
      privateKey: config.googleServiceAccountPrivateKey.replace(/\\n/g, "\n"),
      tokenUri: GOOGLE_TOKEN_URI,
    };
  }

  return null;
}

export function getGoogleSheetsServiceStatus(): GoogleSheetsStatus {
  const creds = parseGoogleServiceAccountCredentials();
  return {
    configured: Boolean(creds),
    serviceAccountEmail: creds?.clientEmail ?? null,
  };
}

export function sanitizeSpreadsheetCell(value: string | null | undefined): string {
  const text = (value ?? "").trim();
  if (!text) return "";
  // Neutralize formula-injection prefixes even when raw mode is overridden in downstream sheets
  if (/^[=+\-@\t\r]/.test(text)) {
    return `'${text}`;
  }
  return text;
}

export function mapLeadToSheetRow(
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
  >,
): string[] {
  const projectLabel =
    PROJECT_TYPE_LABELS[lead.projectType as keyof typeof PROJECT_TYPE_LABELS] || lead.projectType;
  const sourceParts = [lead.utmSource, lead.utmCampaign].filter(Boolean);
  const leadSource =
    sourceParts.length > 0
      ? sourceParts.join(" / ")
      : lead.referrer
        ? `Referral (${lead.referrer})`
        : "Direct Quote Funnel";

  return [
    lead.id,
    lead.createdAt.toISOString(),
    sanitizeSpreadsheetCell(lead.fullName),
    sanitizeSpreadsheetCell(lead.email),
    sanitizeSpreadsheetCell(lead.phone),
    sanitizeSpreadsheetCell(projectLabel),
    sanitizeSpreadsheetCell(lead.projectDescription),
    sanitizeSpreadsheetCell(lead.zipCode),
    sanitizeSpreadsheetCell(lead.budget),
    sanitizeSpreadsheetCell(lead.bookingStatus),
    sanitizeSpreadsheetCell(leadSource),
  ];
}

function createServiceAccountJwt(creds: GoogleServiceAccountCredentials, nowSec: number): string {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const claims = Buffer.from(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: GOOGLE_SHEETS_SCOPE,
      aud: creds.tokenUri,
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  ).toString("base64url");

  const signingInput = `${header}.${claims}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(creds.privateKey).toString("base64url");
  return `${signingInput}.${signature}`;
}

async function getGoogleAccessToken(
  creds: GoogleServiceAccountCredentials,
  fetchImpl: FetchLike = fetch,
): Promise<string> {
  const nowMs = Date.now();
  if (cachedToken && cachedToken.email === creds.clientEmail && cachedToken.expiresAtMs > nowMs + 60_000) {
    return cachedToken.token;
  }

  const assertion = createServiceAccountJwt(creds, Math.floor(nowMs / 1000));
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const resp = await fetchImpl(creds.tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(10_000),
  });

  if (!resp.ok) {
    const errText = (await resp.text()).slice(0, 300);
    throw new Error(`Google OAuth token exchange failed (HTTP ${resp.status}): ${errText}`);
  }

  const json = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) {
    throw new Error("Google OAuth response did not include an access_token.");
  }

  cachedToken = {
    token: json.access_token,
    expiresAtMs: nowMs + (json.expires_in ?? 3600) * 1000,
    email: creds.clientEmail,
  };
  return json.access_token;
}

function escapeSheetTabName(sheetName: string): string {
  const safe = (sheetName || "Leads").trim().replace(/'/g, "''");
  return `'${safe}'`;
}

export function isValidSpreadsheetId(spreadsheetId: string): boolean {
  return /^[a-zA-Z0-9-_]{15,120}$/.test(spreadsheetId.trim());
}

export async function testGoogleSheetConnection(params: {
  spreadsheetId: string;
  sheetName?: string;
  fetchImpl?: FetchLike;
  accessTokenOverride?: string;
}): Promise<GoogleSheetsConnectionTestResult> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const spreadsheetId = params.spreadsheetId.trim();
  const sheetName = (params.sheetName || "Leads").trim();

  if (!isValidSpreadsheetId(spreadsheetId)) {
    return { success: false, errorMessage: "Invalid Google Spreadsheet ID format." };
  }

  let token = params.accessTokenOverride;
  if (!token) {
    const creds = parseGoogleServiceAccountCredentials();
    if (!creds) {
      return {
        success: false,
        errorMessage:
          "Shared Eta Logics Google service account credentials are not configured on the server.",
      };
    }
    try {
      token = await getGoogleAccessToken(creds, fetchImpl);
    } catch (err) {
      return {
        success: false,
        errorMessage: err instanceof Error ? err.message : "Google authentication failed.",
      };
    }
  }

  const url = `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties.title`;
  try {
    const resp = await fetchImpl(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });

    if (!resp.ok) {
      const snippet = (await resp.text()).slice(0, 300);
      return {
        success: false,
        httpStatus: resp.status,
        errorMessage:
          resp.status === 403 || resp.status === 404
            ? `Cannot access spreadsheet (HTTP ${resp.status}). Verify the Spreadsheet ID and share the sheet with the Eta Logics service account email as Editor.`
            : `Google Sheets API error (HTTP ${resp.status}): ${snippet}`,
      };
    }

    const data = (await resp.json()) as {
      properties?: { title?: string };
      sheets?: Array<{ properties?: { title?: string } }>;
    };
    const sheetNames = (data.sheets || [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t));
    const sheetFound = sheetNames.includes(sheetName);

    return {
      success: true,
      httpStatus: resp.status,
      spreadsheetTitle: data.properties?.title || "Untitled Spreadsheet",
      sheetNames,
      sheetFound,
      errorMessage: sheetFound
        ? undefined
        : `Connected to spreadsheet, but tab '${sheetName}' was not found. Available tabs: ${sheetNames.join(", ") || "none"}.`,
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: err instanceof Error ? err.message : "Google Sheets connection failed.",
    };
  }
}

export async function appendLeadToGoogleSheet(params: {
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
  fetchImpl?: FetchLike;
  accessTokenOverride?: string;
}): Promise<GoogleSheetsAppendResult> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const spreadsheetId = params.spreadsheetId.trim();
  const sheetName = (params.sheetName || "Leads").trim();

  if (!isValidSpreadsheetId(spreadsheetId)) {
    return { success: false, duplicateSkipped: false, errorMessage: "Invalid Spreadsheet ID." };
  }

  let token = params.accessTokenOverride;
  if (!token) {
    const creds = parseGoogleServiceAccountCredentials();
    if (!creds) {
      return {
        success: false,
        duplicateSkipped: false,
        errorMessage:
          "Google service account credentials are not configured (set GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY).",
      };
    }
    try {
      token = await getGoogleAccessToken(creds, fetchImpl);
    } catch (err) {
      return {
        success: false,
        duplicateSkipped: false,
        errorMessage: err instanceof Error ? err.message : "Google OAuth authentication failed.",
      };
    }
  }

  const tabRange = escapeSheetTabName(sheetName);

  try {
    // Step 1: Read column A to enforce strict row-level idempotency by Lead ID
    const checkUrl = `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${tabRange}!A:A`)}`;
    const checkResp = await fetchImpl(checkUrl, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });

    if (!checkResp.ok) {
      const errText = (await checkResp.text()).slice(0, 400);
      return {
        success: false,
        duplicateSkipped: false,
        httpStatus: checkResp.status,
        responseSnippet: errText,
        errorMessage: `Google Sheets read failed (HTTP ${checkResp.status}): ${errText}`,
      };
    }

    const existing = (await checkResp.json()) as { values?: string[][] };
    const existingColumnA = (existing.values || []).map((row) => (row[0] || "").trim());

    const existingRowIndex = existingColumnA.findIndex((val) => val === params.lead.id);
    if (existingRowIndex !== -1) {
      return {
        success: true,
        duplicateSkipped: true,
        httpStatus: 200,
        externalReference: `${sheetName}!A${existingRowIndex + 1}`,
        responseSnippet: "Lead ID already present in spreadsheet; duplicate row prevented.",
      };
    }

    const rowsToAppend: string[][] = [];
    if (existingColumnA.length === 0) {
      rowsToAppend.push([...LEAD_SHEET_COLUMNS]);
    }
    rowsToAppend.push(mapLeadToSheetRow(params.lead));

    // Step 2: Append header (if empty) + lead row using RAW input option (prevents formula evaluation)
    const appendUrl = `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${tabRange}!A:K`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
    const appendResp = await fetchImpl(appendUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ values: rowsToAppend }),
      signal: AbortSignal.timeout(10_000),
    });

    const respText = await appendResp.text();
    if (!appendResp.ok) {
      return {
        success: false,
        duplicateSkipped: false,
        httpStatus: appendResp.status,
        responseSnippet: respText.slice(0, 400),
        errorMessage: `Google Sheets append failed (HTTP ${appendResp.status}): ${respText.slice(0, 300)}`,
      };
    }

    let updatedRange = `${sheetName}!appended`;
    try {
      const parsed = JSON.parse(respText) as { updates?: { updatedRange?: string } };
      if (parsed.updates?.updatedRange) {
        updatedRange = parsed.updates.updatedRange;
      }
    } catch {
      // keep fallback reference
    }

    return {
      success: true,
      duplicateSkipped: false,
      httpStatus: appendResp.status,
      externalReference: updatedRange,
      responseSnippet: respText.slice(0, 400),
    };
  } catch (err) {
    return {
      success: false,
      duplicateSkipped: false,
      errorMessage: err instanceof Error ? err.message : "Google Sheets transport error.",
    };
  }
}
