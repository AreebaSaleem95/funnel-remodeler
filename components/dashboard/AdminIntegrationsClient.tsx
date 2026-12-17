"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Mail,
  RefreshCw,
  Send,
  Webhook,
  XCircle,
} from "lucide-react";

interface IntegrationSettingsState {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  isDemo: boolean;
  ownerEmail: string;
  followUpEmailsEnabled: boolean;
  googleSheetsEnabled: boolean;
  googleSpreadsheetId: string;
  googleSheetName: string;
  webhookEnabled: boolean;
  webhookUrl: string;
  hasWebhookSecret: boolean;
}

interface DeliveryRow {
  id: string;
  destinationType: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  httpStatus: number | null;
  errorMessage: string | null;
  externalReference: string | null;
  lastAttemptAt: string | null;
  succeededAt: string | null;
  updatedAt: string;
  lead: {
    id: string;
    fullName: string;
    email: string;
    projectType: string;
  };
}

interface IntegrationsApiResponse {
  settings: IntegrationSettingsState;
  googleServiceAccount: {
    configured: boolean;
    serviceAccountEmail: string | null;
  };
  statusSummary: {
    lastSheetSyncAt: string | null;
    lastSheetRange: string | null;
    lastWebhookStatus: string | null;
    lastWebhookHttpStatus: number | null;
    lastWebhookError: string | null;
    lastWebhookAttemptAt: string | null;
  };
  monitoring: {
    succeeded: number;
    failed: number;
    pending: number;
  };
  recentDeliveries: DeliveryRow[];
}

function statusPillClass(status: string): string {
  if (status === "success") return "bg-emerald-50 text-emerald-800 border-emerald-200";
  if (status === "failed") return "bg-red-50 text-red-800 border-red-200";
  return "bg-amber-50 text-amber-800 border-amber-200";
}

export function AdminIntegrationsClient() {
  const [data, setData] = useState<IntegrationsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingSheets, setTestingSheets] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const [ownerEmail, setOwnerEmail] = useState("");
  const [followUpEmailsEnabled, setFollowUpEmailsEnabled] = useState(true);
  const [googleSheetsEnabled, setGoogleSheetsEnabled] = useState(false);
  const [googleSpreadsheetId, setGoogleSpreadsheetId] = useState("");
  const [googleSheetName, setGoogleSheetName] = useState("Leads");
  const [webhookEnabled, setWebhookEnabled] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch("/api/admin/integrations");
      if (!resp.ok) {
        const err = (await resp.json()) as { error?: string };
        throw new Error(err.error || "Failed to load integration settings.");
      }
      const json = (await resp.json()) as IntegrationsApiResponse;
      setData(json);
      setOwnerEmail(json.settings.ownerEmail);
      setFollowUpEmailsEnabled(json.settings.followUpEmailsEnabled);
      setGoogleSheetsEnabled(json.settings.googleSheetsEnabled);
      setGoogleSpreadsheetId(json.settings.googleSpreadsheetId);
      setGoogleSheetName(json.settings.googleSheetName || "Leads");
      setWebhookEnabled(json.settings.webhookEnabled);
      setWebhookUrl(json.settings.webhookUrl);
      setWebhookSecret("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const resp = await fetch("/api/admin/integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerEmail: ownerEmail.trim(),
          followUpEmailsEnabled,
          googleSheetsEnabled,
          googleSpreadsheetId: googleSpreadsheetId.trim() || null,
          googleSheetName: googleSheetName.trim() || "Leads",
          webhookEnabled,
          webhookUrl: webhookUrl.trim() || null,
          ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}),
        }),
      });
      const json = (await resp.json()) as {
        error?: string;
        suppressedFollowUps?: number;
      };
      if (!resp.ok) {
        throw new Error(json.error || "Failed to save settings.");
      }
      const suppressedNote =
        json.suppressedFollowUps && json.suppressedFollowUps > 0
          ? ` ${json.suppressedFollowUps} pending follow-up job(s) suppressed.`
          : "";
      setNotice(`Integration and routing settings saved.${suppressedNote}`);
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleTestSheets() {
    setTestingSheets(true);
    setNotice(null);
    setError(null);
    try {
      const resp = await fetch("/api/admin/integrations/test-sheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spreadsheetId: googleSpreadsheetId.trim(),
          sheetName: googleSheetName.trim() || "Leads",
        }),
      });
      const json = (await resp.json()) as {
        success?: boolean;
        spreadsheetTitle?: string;
        sheetFound?: boolean;
        errorMessage?: string;
      };
      if (!resp.ok || !json.success) {
        throw new Error(json.errorMessage || "Google Sheets connection test failed.");
      }
      setNotice(
        json.sheetFound
          ? `Connected to Google Sheet "${json.spreadsheetTitle}" (tab "${googleSheetName.trim() || "Leads"}" verified).`
          : json.errorMessage || `Connected to "${json.spreadsheetTitle}".`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google Sheets test failed.");
    } finally {
      setTestingSheets(false);
    }
  }

  async function handleTestWebhook() {
    setTestingWebhook(true);
    setNotice(null);
    setError(null);
    try {
      const resp = await fetch("/api/admin/integrations/test-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookUrl: webhookUrl.trim(),
          ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}),
        }),
      });
      const json = (await resp.json()) as {
        success?: boolean;
        httpStatus?: number;
        errorMessage?: string;
      };
      if (!resp.ok || !json.success) {
        throw new Error(json.errorMessage || "Webhook test failed.");
      }
      setNotice(`Test webhook delivered successfully (HTTP ${json.httpStatus ?? 200}).`);
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Webhook test failed.");
    } finally {
      setTestingWebhook(false);
    }
  }

  async function handleRetryDelivery(deliveryId?: string) {
    setRetryingId(deliveryId || "all");
    setNotice(null);
    setError(null);
    try {
      const resp = await fetch("/api/admin/integrations/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deliveryId ? { deliveryId } : {}),
      });
      const json = (await resp.json()) as {
        error?: string;
        stats?: { succeeded: number; failed: number; retried: number };
      };
      if (!resp.ok) throw new Error(json.error || "Retry failed.");
      setNotice(
        `Retry completed: ${json.stats?.succeeded ?? 0} succeeded, ${json.stats?.retried ?? 0} queued for retry, ${json.stats?.failed ?? 0} failed.`,
      );
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retry failed.");
    } finally {
      setRetryingId(null);
    }
  }

  if (loading && !data) {
    return <p className="py-10 text-center text-sm text-[#6B7280]">Loading integration settings...</p>;
  }

  return (
    <div className="space-y-6">
      {/* Routing Architecture Summary */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E5E4DF] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2F4F46]">
            <Database className="h-4 w-4" />
            PostgreSQL Backup
          </div>
          <p className="mt-2 text-sm font-semibold text-emerald-800">Always Active</p>
          <p className="mt-0.5 text-xs text-[#6B7280]">Every lead is saved before routing.</p>
        </div>

        <div className="rounded-lg border border-[#E5E4DF] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2F4F46]">
            <Mail className="h-4 w-4" />
            Client Email Alerts
          </div>
          <p className="mt-2 text-sm font-semibold text-emerald-800">Always Active</p>
          <p className="mt-0.5 truncate text-xs text-[#6B7280]">{ownerEmail || "—"}</p>
        </div>

        <div className="rounded-lg border border-[#E5E4DF] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2F4F46]">
            <FileSpreadsheet className="h-4 w-4" />
            Google Sheets Export
          </div>
          <p className="mt-2 text-sm font-semibold text-[#1C2321]">
            {googleSheetsEnabled ? "Enabled" : "Disabled"}
          </p>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            {data?.statusSummary.lastSheetSyncAt
              ? `Last sync ${new Date(data.statusSummary.lastSheetSyncAt).toLocaleString()}`
              : "No sync recorded yet"}
          </p>
        </div>

        <div className="rounded-lg border border-[#E5E4DF] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2F4F46]">
            <Webhook className="h-4 w-4" />
            Zapier / CRM Webhook
          </div>
          <p className="mt-2 text-sm font-semibold text-[#1C2321]">
            {webhookEnabled ? "Enabled" : "Disabled"}
          </p>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            {data?.statusSummary.lastWebhookStatus
              ? `Last: ${data.statusSummary.lastWebhookStatus} (HTTP ${data.statusSummary.lastWebhookHttpStatus ?? "—"})`
              : "No webhook delivery yet"}
          </p>
        </div>
      </section>

      {data?.settings.isDemo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
          <div>
            <strong>Demo Account Routing Mode:</strong>{" "}
            {!googleSpreadsheetId.trim().startsWith("demo_sheet_") && googleSpreadsheetId.trim() ? (
              <span className="font-semibold text-emerald-900">
                Real Google Sheet ID active
              </span>
            ) : (
              <span>Simulated Demo Sheet active</span>
            )}{" "}
            ·{" "}
            {!webhookUrl.trim().startsWith("demo://zapier/") && webhookUrl.trim() ? (
              <span className="font-semibold text-emerald-900">
                Real HTTPS Zapier Catch Hook active
              </span>
            ) : (
              <span>Simulated Demo Zapier active</span>
            )}
            . Replace the Spreadsheet ID or Webhook URL below with real values anytime to send leads live for your demo video.
          </div>
          <Link
            href="/admin/demo"
            className="shrink-0 rounded-md bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-950"
          >
            Open Live Demo Studio &rarr;
          </Link>
        </div>
      )}

      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Google Sheets (First Priority) */}
        <section className="rounded-lg border border-[#E5E4DF] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F0EFEA] pb-4">
            <div>
              <h2 className="text-base font-semibold text-[#1C2321]">
                1. Google Sheets Integration (Shared Eta Logics Service Account)
              </h2>
              <p className="mt-1 text-xs text-[#6B7280]">
                Appends every new quote lead to this client&apos;s dedicated Google Sheet using Lead ID deduplication.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#1C2321]">
              <input
                type="checkbox"
                checked={googleSheetsEnabled}
                onChange={(e) => setGoogleSheetsEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-[#D4D4CE] text-[#2F4F46]"
              />
              Enable Google Sheets
            </label>
          </div>

          <div className="mt-4 rounded-md border border-[#E5E4DF] bg-[#FAF9F6] p-3.5 text-xs text-[#374151]">
            <strong>Server Service Account Status:</strong>{" "}
            {data?.googleServiceAccount.configured ? (
              <span className="font-semibold text-emerald-800">
                Configured ({data.googleServiceAccount.serviceAccountEmail})
              </span>
            ) : data?.settings.isDemo && googleSpreadsheetId.trim().startsWith("demo_sheet_") ? (
              <span className="font-semibold text-emerald-800">
                Demo Google Sheets API Active (Simulated Sheet Mirror — zero external credentials needed)
              </span>
            ) : (
              <span className="font-semibold text-amber-800">
                Not configured on server — set GOOGLE_SERVICE_ACCOUNT_JSON (or EMAIL + PRIVATE_KEY) in server environment variables, or use a demo_sheet_* ID in Demo Mode.
              </span>
            )}
            <p className="mt-1 text-[#6B7280]">
              Share the client&apos;s Google Sheet as <strong>Editor</strong> with the Eta Logics service account email above. Credentials stay strictly server-side.
            </p>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="googleSpreadsheetId" className="block text-xs font-medium text-[#1C2321]">
                Google Spreadsheet ID
              </label>
              <input
                id="googleSpreadsheetId"
                type="text"
                placeholder="e.g. 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                value={googleSpreadsheetId}
                onChange={(e) => setGoogleSpreadsheetId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D4D4CE] px-3 py-2 font-mono text-xs text-[#1C2321]"
              />
            </div>

            <div>
              <label htmlFor="googleSheetName" className="block text-xs font-medium text-[#1C2321]">
                Sheet Tab Name
              </label>
              <input
                id="googleSheetName"
                type="text"
                placeholder="Leads"
                value={googleSheetName}
                onChange={(e) => setGoogleSheetName(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D4D4CE] px-3 py-2 text-xs text-[#1C2321]"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={testingSheets || !googleSpreadsheetId.trim()}
              onClick={() => void handleTestSheets()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#C9D8D2] bg-[#EEF3F1] px-3.5 py-2 text-xs font-semibold text-[#2F4F46] hover:bg-[#DFEBE6] disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              {testingSheets ? "Testing Sheet Access..." : "Test Google Sheet Connection"}
            </button>
            {data?.statusSummary.lastSheetRange && (
              <span className="font-mono text-xs text-[#6B7280]">
                Last synced range: {data.statusSummary.lastSheetRange}
              </span>
            )}
          </div>
        </section>

        {/* 2. Configurable Webhook (Zapier) */}
        <section className="rounded-lg border border-[#E5E4DF] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F0EFEA] pb-4">
            <div>
              <h2 className="text-base font-semibold text-[#1C2321]">
                2. Configurable Outbound Webhook (Zapier / External CRM)
              </h2>
              <p className="mt-1 text-xs text-[#6B7280]">
                Posts signed JSON payloads over HTTPS with stable idempotency keys. Localhost and private IP ranges are blocked (SSRF protection).
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#1C2321]">
              <input
                type="checkbox"
                checked={webhookEnabled}
                onChange={(e) => setWebhookEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-[#D4D4CE] text-[#2F4F46]"
              />
              Enable Webhook
            </label>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="webhookUrl" className="block text-xs font-medium text-[#1C2321]">
                HTTPS Webhook URL (e.g. Zapier Catch Hook)
              </label>
              <input
                id="webhookUrl"
                type="text"
                placeholder="https://hooks.zapier.com/hooks/catch/... or demo://zapier/..."
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D4D4CE] px-3 py-2 text-xs text-[#1C2321]"
              />
            </div>

            <div>
              <label htmlFor="webhookSecret" className="block text-xs font-medium text-[#1C2321]">
                Per-Tenant Signing Secret{" "}
                {data?.settings.hasWebhookSecret && (
                  <span className="ml-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                    Configured
                  </span>
                )}
              </label>
              <input
                id="webhookSecret"
                type="password"
                autoComplete="new-password"
                placeholder={
                  data?.settings.hasWebhookSecret
                    ? "Leave blank to keep existing secret"
                    : "Optional HMAC-SHA256 signing secret"
                }
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D4D4CE] px-3 py-2 text-xs text-[#1C2321]"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={testingWebhook || !webhookUrl.trim()}
              onClick={() => void handleTestWebhook()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C2321] hover:bg-[#FAF9F6] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {testingWebhook ? "Sending Test Payload..." : "Test Webhook"}
            </button>
            {data?.statusSummary.lastWebhookError && (
              <span className="text-xs text-red-700">
                Last error: {data.statusSummary.lastWebhookError}
              </span>
            )}
          </div>
        </section>

        {/* 3. Follow-Up Emails ON/OFF Switch & Client Notification Email */}
        <section className="rounded-lg border border-[#E5E4DF] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F0EFEA] pb-4">
            <div>
              <h2 className="text-base font-semibold text-[#1C2321]">
                3. Follow-Up Emails &amp; Client Notification Settings
              </h2>
              <p className="mt-1 text-xs text-[#6B7280]">
                Control Day 1, Day 3, and Day 7 marketing follow-ups per tenant. Switching OFF suppresses pending follow-ups immediately while keeping instant client alerts and quote confirmations active.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#1C2321]">
              <input
                id="followUpEmailsEnabled"
                type="checkbox"
                checked={followUpEmailsEnabled}
                onChange={(e) => setFollowUpEmailsEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-[#D4D4CE] text-[#2F4F46]"
              />
              Follow-Up Emails: {followUpEmailsEnabled ? "ON" : "OFF"}
            </label>
          </div>

          <div className="mt-4 max-w-md">
            <label htmlFor="ownerEmail" className="block text-xs font-medium text-[#1C2321]">
              Client Lead Notification Email (Always Triggered)
            </label>
            <input
              id="ownerEmail"
              type="email"
              required
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D4D4CE] px-3 py-2 text-xs text-[#1C2321]"
            />
          </div>

          <div className="mt-5">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[#2F4F46] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#233C35] disabled:opacity-60"
            >
              {saving ? "Saving Settings..." : "Save Integration Settings"}
            </button>
          </div>
        </section>
      </form>

      {/* 4. Delivery Monitoring */}
      <section className="rounded-lg border border-[#E5E4DF] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#1C2321]">
              Integration Delivery Monitoring
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Durable delivery tracking across Google Sheets, Webhooks, and Client Email Alerts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={retryingId !== null}
              onClick={() => void handleRetryDelivery()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#C9D8D2] bg-[#EEF3F1] px-3 py-1.5 text-xs font-semibold text-[#2F4F46] hover:bg-[#DFEBE6] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${retryingId === "all" ? "animate-spin" : ""}`} />
              Process Pending Queue
            </button>
            <button
              type="button"
              onClick={() => void loadSettings()}
              className="rounded-md border border-[#D4D4CE] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#FAF9F6]"
            >
              Refresh
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border border-emerald-200 bg-emerald-50/50 p-3.5">
            <p className="text-xs font-medium text-emerald-800">Successful Deliveries</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-950">
              {data?.monitoring.succeeded ?? 0}
            </p>
          </div>
          <div className="rounded-md border border-red-200 bg-red-50/50 p-3.5">
            <p className="text-xs font-medium text-red-800">Failed Deliveries</p>
            <p className="mt-1 text-2xl font-semibold text-red-950">
              {data?.monitoring.failed ?? 0}
            </p>
          </div>
          <div className="rounded-md border border-amber-200 bg-amber-50/50 p-3.5">
            <p className="text-xs font-medium text-amber-800">Pending / Retrying</p>
            <p className="mt-1 text-2xl font-semibold text-amber-950">
              {data?.monitoring.pending ?? 0}
            </p>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E4DF] bg-[#FAF9F6] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-3 py-2.5">Lead</th>
                <th className="px-3 py-2.5">Destination</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Attempts</th>
                <th className="px-3 py-2.5">HTTP / Ref</th>
                <th className="px-3 py-2.5">Last Error</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EFEA]">
              {!data || data.recentDeliveries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-[#6B7280]">
                    No integration deliveries recorded yet. Submit a quote lead to see live tracking.
                  </td>
                </tr>
              ) : (
                data.recentDeliveries.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-3 py-2.5 font-medium text-[#1C2321]">
                      <Link
                        href={`/admin/leads/${row.lead.id}`}
                        className="hover:text-[#2F4F46] hover:underline"
                      >
                        {row.lead.fullName}
                      </Link>
                      <div className="text-[11px] text-[#6B7280]">{row.lead.email}</div>
                    </td>
                    <td className="px-3 py-2.5 font-medium capitalize text-[#374151]">
                      {row.destinationType.replace("_", " ")}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${statusPillClass(row.status)}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-[#374151]">
                      {row.attempts}/{row.maxAttempts}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[#4B5563]">
                      {row.httpStatus ? `HTTP ${row.httpStatus}` : row.externalReference || "—"}
                    </td>
                    <td className="max-w-xs truncate px-3 py-2.5 text-red-700" title={row.errorMessage || ""}>
                      {row.errorMessage || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {row.status !== "success" && (
                        <button
                          type="button"
                          disabled={retryingId !== null}
                          onClick={() => void handleRetryDelivery(row.id)}
                          className="rounded border border-[#D4D4CE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1C2321] hover:bg-[#FAF9F6] disabled:opacity-50"
                        >
                          {retryingId === row.id ? "Retrying..." : "Retry"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
