"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Webhook,
  XCircle,
} from "lucide-react";

interface DemoSheetRow {
  id: string;
  leadId: string | null;
  spreadsheetId: string;
  sheetName: string;
  rowNumber: number;
  values: string[];
  createdAt: string;
}

interface DemoWebhookEvent {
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
  payload: Record<string, unknown>;
  createdAt: string;
}

interface InspectorResponse {
  tenant: {
    id: string;
    name: string;
    slug: string;
    isDemo: boolean;
    googleSheetsEnabled: boolean;
    googleSpreadsheetId: string | null;
    googleSheetName: string;
    webhookEnabled: boolean;
    webhookUrl: string | null;
    followUpEmailsEnabled: boolean;
  };
  columns: string[];
  sheetRows: DemoSheetRow[];
  webhookEvents: DemoWebhookEvent[];
  simulateWebhookOutage: boolean;
  summary: {
    leadCount: number;
    bookedCount: number;
    pendingFollowUps: number;
  };
}

export function AdminDemoStudioClient() {
  const [data, setData] = useState<InspectorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [togglingOutage, setTogglingOutage] = useState(false);
  const [expandedWebhookId, setExpandedWebhookId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadInspector = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch("/api/demo/inspector");
      const json = (await resp.json()) as InspectorResponse & { error?: string };
      if (!resp.ok) throw new Error(json.error || "Failed to load Demo Studio.");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Demo Studio.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInspector();
  }, [loadInspector]);

  async function handleToggleOutage() {
    if (!data) return;
    setTogglingOutage(true);
    setNotice(null);
    setError(null);
    try {
      const next = !data.simulateWebhookOutage;
      const resp = await fetch("/api/demo/inspector", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ simulateWebhookOutage: next }),
      });
      const json = (await resp.json()) as { error?: string; simulateWebhookOutage?: boolean };
      if (!resp.ok) throw new Error(json.error || "Could not toggle simulated outage.");
      setNotice(
        json.simulateWebhookOutage
          ? "Simulated Zapier Outage (HTTP 503) is now ON. Submit a quote or run Test Webhook to demonstrate failure alerting & PostgreSQL safety."
          : "Simulated Zapier Outage is now OFF. Webhooks will return HTTP 200 OK; you can retry failed deliveries in Integrations.",
      );
      await loadInspector();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not toggle simulated outage.");
    } finally {
      setTogglingOutage(false);
    }
  }

  async function handleResetDemo() {
    if (
      !window.confirm(
        "Reset Oakline Kitchen & Bath demo data? This restores the 6 fictional leads, Demo Google Sheet rows, Demo Zapier logs, and default settings.",
      )
    ) {
      return;
    }
    setResetting(true);
    setNotice(null);
    setError(null);
    try {
      const resp = await fetch("/api/demo/reset", { method: "POST" });
      const json = (await resp.json()) as {
        error?: string;
        leadsCreated?: number;
        sheetRowsCreated?: number;
        webhookEventsCreated?: number;
      };
      if (!resp.ok) throw new Error(json.error || "Demo reset failed.");
      setNotice(
        `Demo environment reset cleanly: ${json.leadsCreated ?? 0} fictional leads, ${json.sheetRowsCreated ?? 0} Demo Sheet rows, and ${json.webhookEventsCreated ?? 0} Demo Zapier webhook logs restored.`,
      );
      await loadInspector();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo reset failed.");
    } finally {
      setResetting(false);
    }
  }

  function handleDownloadCsv() {
    if (!data) return;
    const csvCell = (val: string) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const lines = [
      data.columns.map(csvCell).join(","),
      ...data.sheetRows.map((r) => r.values.map(csvCell).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "oakline-demo-google-sheet-leads.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading && !data) {
    return <p className="py-10 text-center text-sm text-[#6B7280]">Loading Demo Studio...</p>;
  }

  return (
    <div className="space-y-6">
      {/* Top Presentation Controls */}
      <section className="rounded-xl border border-amber-300 bg-amber-50/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-amber-200 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-950">
                DEMO API STUDIO
              </span>
              <span className="text-xs font-medium text-amber-900">
                100% self-contained • No real emails or external credentials required
              </span>
            </div>
            <p className="mt-1.5 text-sm text-[#374151]">
              Every lead submitted on the public funnel is saved in <strong>PostgreSQL</strong>, triggers simulated{" "}
              <strong>Resend emails</strong>, appends to the <strong>Demo Google Sheet</strong> below, and fires a signed{" "}
              <strong>Demo Zapier Webhook</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/#quote-form"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#2F4F46] px-4 py-2 text-xs font-semibold text-white hover:bg-[#233C35]"
            >
              <Play className="h-3.5 w-3.5" />
              Submit Live Demo Quote
            </Link>
            <button
              type="button"
              onClick={() => void loadInspector()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C2321] hover:bg-[#FAF9F6]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Live Data
            </button>
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleResetDemo()}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-400 bg-white px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {resetting ? "Resetting..." : "Reset Demo Data"}
            </button>
          </div>
        </div>
      </section>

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

      {/* 3-Minute Manager Presentation Script */}
      <section className="rounded-xl border border-[#E5E4DF] bg-white p-6">
        <h2 className="text-base font-semibold text-[#1C2321]">
          3-Minute Manager Demo Walkthrough
        </h2>
        <p className="mt-0.5 text-xs text-[#6B7280]">
          Follow these 6 steps to showcase the complete quote-to-booking &amp; CRM-routing workflow.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              step: "Step 1",
              title: "Capture a New Quote",
              desc: "Open the public funnel, click 'Demo: Fill Sample Homeowner', and submit.",
              href: "/#quote-form",
              cta: "Open Landing Page",
            },
            {
              step: "Step 2",
              title: "Verify Google Sheet & Zapier",
              desc: "Refresh Demo Studio to see the new row in Columns A–K and the HMAC-signed JSON payload.",
              href: "#demo-sheet",
              cta: "Jump to Sheet",
            },
            {
              step: "Step 3",
              title: "Inspect Emails & Day 1 Follow-Up",
              desc: "Open any lead to preview Customer Confirmation, Owner Alert, and click 'Demo: Trigger Day 1'.",
              href: "/admin/leads",
              cta: "Open Leads",
            },
            {
              step: "Step 4",
              title: "Book Consultation -> Auto-Stop",
              desc: "Use the Demo Consultation Picker on Thank You (or Mark as Booked) to cancel Day 3 & Day 7.",
              href: "/admin/leads",
              cta: "Test Booking",
            },
            {
              step: "Step 5",
              title: "Toggle Follow-Ups OFF/ON",
              desc: "Switch per-client Automated Follow-Ups OFF in Integrations — pending jobs suppress immediately.",
              href: "/admin/settings",
              cta: "Open Integrations",
            },
            {
              step: "Step 6",
              title: "Failure Resilience & Retry",
              desc: "One seeded lead has a simulated HTTP 503 webhook failure — click Retry in Integrations to recover.",
              href: "/admin/settings",
              cta: "Retry Failed Job",
            },
          ].map((card) => (
            <div
              key={card.step}
              className="flex flex-col justify-between rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] p-4"
            >
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#2F4F46]">
                  {card.step}
                </span>
                <h3 className="mt-1 text-sm font-semibold text-[#1C2321]">{card.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">{card.desc}</p>
              </div>
              <Link
                href={card.href}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#2F4F46] hover:underline"
              >
                {card.cta}
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Live Demo Google Sheet Viewer */}
      <section id="demo-sheet" className="overflow-hidden rounded-xl border border-[#E5E4DF] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-200 bg-emerald-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-emerald-300" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">
                  Oakline Kitchen &amp; Bath — Demo Leads Sheet
                </h2>
                <span className="rounded bg-emerald-700 px-2 py-0.5 text-[10px] font-bold uppercase">
                  DEMO GOOGLE SHEETS API
                </span>
              </div>
              <p className="font-mono text-[11px] text-emerald-200">
                Spreadsheet ID: {data?.tenant.googleSpreadsheetId || "demo_sheet_oakline_kitchen_bath"} • Tab:{" "}
                {data?.tenant.googleSheetName || "Leads"} • {data?.sheetRows.length ?? 0} row(s) synced (Column-A Lead ID deduplicated)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#D4D4CE] bg-[#F3F4F6] text-[11px] font-semibold text-[#374151]">
                <th className="border-r border-[#E5E4DF] px-2.5 py-2 text-center text-[#6B7280]">#</th>
                {(data?.columns ?? []).map((col, idx) => (
                  <th key={col} className="whitespace-nowrap border-r border-[#E5E4DF] px-3 py-2">
                    <span className="mr-1 font-mono text-[10px] text-[#6B7280]">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E4DF] font-mono text-[11px]">
              {!data || data.sheetRows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-8 text-center font-sans text-xs text-[#6B7280]">
                    No Demo Google Sheet rows yet. Submit a quote on the landing page or click Reset Demo Data.
                  </td>
                </tr>
              ) : (
                data.sheetRows.map((row) => (
                  <tr key={row.id} className="hover:bg-emerald-50/40">
                    <td className="border-r border-[#E5E4DF] bg-[#FAF9F6] px-2.5 py-2 text-center text-[#6B7280]">
                      {row.rowNumber}
                    </td>
                    {row.values.map((cell, cIdx) => (
                      <td
                        key={`${row.id}-${cIdx}`}
                        className={`border-r border-[#E5E4DF] px-3 py-2 text-[#1C2321] ${
                          cIdx === 6 ? "max-w-[240px] truncate" : "whitespace-nowrap"
                        }`}
                        title={cell}
                      >
                        {cIdx === 0 && row.leadId ? (
                          <Link
                            href={`/admin/leads/${row.leadId}`}
                            className="text-[#2F4F46] underline"
                          >
                            {cell}
                          </Link>
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live Demo Zapier Webhook Inspector */}
      <section className="rounded-xl border border-[#E5E4DF] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F0EFEA] pb-4">
          <div className="flex items-start gap-2.5">
            <Webhook className="mt-0.5 h-5 w-5 text-[#2F4F46]" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-[#1C2321]">
                  Demo Zapier Catch Hook Inspector
                </h2>
                <span className="rounded bg-[#EEF3F1] px-2 py-0.5 text-[10px] font-bold uppercase text-[#2F4F46]">
                  HMAC-SHA256 VERIFIED
                </span>
              </div>
              <p className="mt-0.5 font-mono text-xs text-[#6B7280]">
                Endpoint: {data?.tenant.webhookUrl || "demo://zapier/hooks/catch/oakline-kitchen-bath"}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={togglingOutage}
            onClick={() => void handleToggleOutage()}
            className={`inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition ${
              data?.simulateWebhookOutage
                ? "border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
                : "border-[#D4D4CE] bg-white text-[#1C2321] hover:bg-[#FAF9F6]"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {data?.simulateWebhookOutage
              ? "Outage Simulation: ON (Returns HTTP 503)"
              : "Simulate Zapier Outage (HTTP 503)"}
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {!data || data.webhookEvents.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#6B7280]">
              No demo webhook payloads captured yet. Submit a quote or run Test Webhook in Integrations.
            </p>
          ) : (
            data.webhookEvents.map((evt) => {
              const isOpen = expandedWebhookId === evt.id;
              return (
                <div key={evt.id} className="rounded-lg border border-[#E5E4DF] bg-[#FAF9F6]">
                  <button
                    type="button"
                    onClick={() => setExpandedWebhookId(isOpen ? null : evt.id)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left text-xs hover:bg-[#F3F2EC]"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 text-[#6B7280]" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-[#6B7280]" />
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          evt.success
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-red-100 text-red-900"
                        }`}
                      >
                        HTTP {evt.httpStatus}
                      </span>
                      <span className="font-mono font-semibold text-[#1C2321]">{evt.event}</span>
                      {evt.signatureVerified && (
                        <span className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[10px] font-medium text-emerald-800 ring-1 ring-emerald-200">
                          <ShieldCheck className="h-3 w-3" />
                          Signature Valid
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-[#6B7280]">
                        key: {evt.idempotencyKey}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#6B7280]">
                      {new Date(evt.createdAt).toLocaleString()}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#E5E4DF] bg-white p-4">
                      {evt.signatureHeader && (
                        <p className="mb-2 break-all font-mono text-[11px] text-[#4B5563]">
                          <strong>X-Oakline-Signature-256:</strong> {evt.signatureHeader}
                        </p>
                      )}
                      <pre className="max-h-72 overflow-auto rounded-md bg-[#1C2321] p-3.5 font-mono text-[11px] leading-relaxed text-emerald-100">
                        {JSON.stringify(evt.payload, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
