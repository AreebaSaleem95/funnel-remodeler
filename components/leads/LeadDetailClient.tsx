"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CheckCircle2, Mail, PhoneCall, Play, RefreshCw } from "lucide-react";
import {
  PROJECT_TYPE_LABELS,
  PROPERTY_TYPE_LABELS,
  TIMELINE_LABELS,
} from "@/lib/validation";

interface LeadDetailData {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  zipCode: string;
  city: string | null;
  state: string | null;
  projectType: string;
  propertyType: string;
  budget: string;
  projectTimeline: string;
  projectDescription: string;
  bookingStatus: string;
  followUpStatus: string;
  emailConsent: boolean;
  whatsappOptIn: boolean;
  contactedAt: string | null;
  ownerReminderSentAt: string | null;
  unsubscribedAt: string | null;
  landingPageUrl: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referrer: string | null;
  isDemo: boolean;
  createdAt: string;
  scheduledFollowUps: Array<{
    id: string;
    sequenceDay: number;
    scheduledAt: string;
    status: string;
    attempts: number;
    maxAttempts: number;
    sentAt: string | null;
    errorMessage: string | null;
    idempotencyKey: string;
  }>;
  emailLogs: Array<{
    id: string;
    emailType: string;
    category: string;
    recipient: string;
    subject: string;
    htmlBody: string | null;
    providerMessageId: string | null;
    status: string;
    errorMessage: string | null;
    sentAt: string | null;
    createdAt: string;
  }>;
  bookings: Array<{
    id: string;
    provider: string;
    externalBookingId: string | null;
    status: string;
    bookedAt: string | null;
    visitScheduledAt: string | null;
    notes: string | null;
  }>;
  visitReminders?: Array<{
    id: string;
    reminderType: string;
    channel: string;
    scheduledAt: string;
    status: string;
    sentAt: string | null;
    errorMessage: string | null;
  }>;
  integrationDeliveries: Array<{
    id: string;
    destinationType: string;
    status: string;
    attempts: number;
    maxAttempts: number;
    httpStatus: number | null;
    externalReference: string | null;
    errorMessage: string | null;
    succeededAt: string | null;
  }>;
  activityLogs: Array<{
    id: string;
    action: string;
    description: string;
    createdAt: string;
  }>;
}

export function LeadDetailClient({ leadId }: { leadId: string }) {
  const [lead, setLead] = useState<LeadDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [previewEmailId, setPreviewEmailId] = useState<string | null>(null);

  const loadLead = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/leads/${leadId}`);
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error || "Could not load lead details.");
      }
      const data = (await response.json()) as { lead: LeadDetailData };
      setLead(data.lead);
      setPreviewEmailId((prev) => prev || data.lead.emailLogs[0]?.id || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load lead.");
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    void loadLead();
  }, [loadLead]);

  async function changeBookingStatus(nextStatus: "not_booked" | "booked" | "cancelled") {
    setBusyAction(`booking:${nextStatus}`);
    setStatusMessage(null);
    setError(null);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId,
          bookingStatus: nextStatus,
          notes: `Updated via Admin Lead Details UI to ${nextStatus}`,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        suppressedCount?: number;
      };
      if (!response.ok) throw new Error(data.error || "Failed to update booking status.");
      setStatusMessage(
        nextStatus === "booked"
          ? `Lead marked as Booked. ${data.suppressedCount ?? 0} pending follow-up(s) cancelled automatically.`
          : `Booking status updated to ${nextStatus.replace("_", " ")}.`,
      );
      await loadLead();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking update failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function markContacted() {
    setBusyAction("contacted");
    setStatusMessage(null);
    setError(null);
    try {
      const response = await fetch(`/api/leads/${leadId}/contacted`, {
        method: "POST",
      });
      const data = (await response.json()) as { error?: string; alreadyContacted?: boolean };
      if (!response.ok) throw new Error(data.error || "Could not mark lead as contacted.");
      setStatusMessage(
        data.alreadyContacted
          ? "Lead was already marked as contacted."
          : "Lead marked as contacted. 10-minute uncontacted owner reminder suppressed.",
      );
      await loadLead();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark lead as contacted.");
    } finally {
      setBusyAction(null);
    }
  }

  async function triggerDemoOwnerReminder() {
    setBusyAction("owner-reminder");
    setStatusMessage(null);
    setError(null);
    try {
      const response = await fetch("/api/demo/trigger-owner-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId }),
      });
      const data = (await response.json()) as {
        error?: string;
        stats?: { sent: number };
      };
      if (!response.ok) throw new Error(data.error || "Could not trigger reminder.");
      setStatusMessage(
        data.stats?.sent
          ? "10-minute uncontacted owner reminder email generated and logged."
          : "Reminder skipped (lead is already contacted, booked, or reminded).",
      );
      await loadLead();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not trigger reminder.");
    } finally {
      setBusyAction(null);
    }
  }

  async function simulateFollowUp(sequenceDay: number) {
    setBusyAction(`sim:${sequenceDay}`);
    setStatusMessage(null);
    setError(null);
    try {
      const response = await fetch("/api/demo/simulate-follow-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, sequenceDay }),
      });
      const data = (await response.json()) as {
        error?: string;
        stats?: { sent: number; suppressedBooked: number; suppressedUnsubscribed: number };
      };
      if (!response.ok) throw new Error(data.error || "Simulation failed.");
      const stats = data.stats;
      if (stats?.sent) {
        setStatusMessage(`Demo test mode: Day ${sequenceDay} follow-up simulated and logged.`);
      } else if (stats?.suppressedBooked) {
        setStatusMessage(`Day ${sequenceDay} follow-up suppressed because lead is already booked.`);
      } else if (stats?.suppressedUnsubscribed) {
        setStatusMessage(`Day ${sequenceDay} follow-up suppressed because lead unsubscribed.`);
      } else {
        setStatusMessage(`Day ${sequenceDay} follow-up is not pending.`);
      }
      await loadLead();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed.");
    } finally {
      setBusyAction(null);
    }
  }

  if (loading && !lead) {
    return <p className="py-10 text-center text-sm text-[#6B7280]">Loading lead record...</p>;
  }

  if (!lead) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        {error || "Lead not found."}
      </div>
    );
  }

  const activePreviewEmail = lead.emailLogs.find((e) => e.id === previewEmailId) || lead.emailLogs[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/leads" className="text-xs font-medium text-[#2F4F46] hover:underline">
            &larr; Back to All Leads
          </Link>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#1C2321]">
            {lead.fullName}
            {lead.isDemo && (
              <span className="ml-2.5 rounded bg-stone-200 px-2 py-0.5 text-xs font-semibold text-stone-700">
                DEMO
              </span>
            )}
          </h1>
          <p className="mt-1 text-xs text-[#6B7280]">
            Lead ID: <span className="font-mono">{lead.id}</span> &bull; Submitted{" "}
            {new Date(lead.createdAt).toLocaleString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lead.contactedAt ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Contacted ({new Date(lead.contactedAt).toLocaleTimeString()})
            </span>
          ) : (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void markContacted()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#2F4F46] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#233C35] disabled:opacity-50"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              {busyAction === "contacted" ? "Saving..." : "Mark as contacted"}
            </button>
          )}
          {lead.isDemo && !lead.contactedAt && !lead.ownerReminderSentAt && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void triggerDemoOwnerReminder()}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
            >
              Demo: Trigger 10m Reminder
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadLead()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D4CE] bg-white px-3 py-2 text-xs font-medium text-[#374151] hover:bg-[#FAF9F6]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {statusMessage && (
        <div role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {statusMessage}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Submitted Project Information + Booking Controls */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-lg border border-[#E5E4DF] bg-white p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#2F4F46]">
              Project &amp; Homeowner Details
            </h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-4 border-b border-[#F3F2EE] pb-2">
                <dt className="text-[#6B7280]">Email</dt>
                <dd className="font-medium text-[#1C2321]">
                  <a href={`mailto:${lead.email}`} className="text-[#2F4F46] hover:underline">
                    {lead.email}
                  </a>
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#F3F2EE] pb-2">
                <dt className="text-[#6B7280]">Phone</dt>
                <dd className="font-medium text-[#1C2321]">
                  <a
                    href={`tel:${lead.phone.replace(/\D/g, "")}`}
                    className="text-[#2F4F46] hover:underline"
                  >
                    {lead.phone}
                  </a>
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#F3F2EE] pb-2">
                <dt className="text-[#6B7280]">Location</dt>
                <dd className="font-medium text-[#1C2321]">
                  {[lead.city, lead.state, lead.zipCode].filter(Boolean).join(" ")}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#F3F2EE] pb-2">
                <dt className="text-[#6B7280]">WhatsApp Opt-In</dt>
                <dd className="font-medium text-[#1C2321]">
                  {lead.whatsappOptIn ? "Yes (WhatsApp preferred)" : "No (Email / SMS)"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#F3F2EE] pb-2">
                <dt className="text-[#6B7280]">Project Type</dt>
                <dd className="font-medium text-[#1C2321]">
                  {PROJECT_TYPE_LABELS[lead.projectType as keyof typeof PROJECT_TYPE_LABELS] ||
                    lead.projectType}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#F3F2EE] pb-2">
                <dt className="text-[#6B7280]">Property Type</dt>
                <dd className="font-medium text-[#1C2321]">
                  {PROPERTY_TYPE_LABELS[lead.propertyType as keyof typeof PROPERTY_TYPE_LABELS] ||
                    lead.propertyType}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#F3F2EE] pb-2">
                <dt className="text-[#6B7280]">Estimated Budget</dt>
                <dd className="font-medium text-[#1C2321]">{lead.budget}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#F3F2EE] pb-2">
                <dt className="text-[#6B7280]">Timeline</dt>
                <dd className="font-medium text-[#1C2321]">
                  {TIMELINE_LABELS[lead.projectTimeline as keyof typeof TIMELINE_LABELS] ||
                    lead.projectTimeline}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#F3F2EE] pb-2">
                <dt className="text-[#6B7280]">Marketing Consent</dt>
                <dd className="font-medium text-[#1C2321]">
                  {lead.unsubscribedAt
                    ? `Unsubscribed (${new Date(lead.unsubscribedAt).toLocaleDateString()})`
                    : lead.emailConsent
                      ? "Opted In"
                      : "Opted Out"}
                </dd>
              </div>
            </dl>

            <div className="mt-4">
              <p className="text-xs font-medium text-[#6B7280]">Project Description</p>
              <p className="mt-1.5 rounded-md bg-[#FAF9F6] p-3 text-sm leading-relaxed text-[#374151]">
                {lead.projectDescription}
              </p>
            </div>

            {(lead.utmSource || lead.utmMedium || lead.utmCampaign) && (
              <div className="mt-4 border-t border-[#F0EFEA] pt-3 text-xs text-[#6B7280]">
                Attribution: source={lead.utmSource || "—"} | medium={lead.utmMedium || "—"} |
                campaign={lead.utmCampaign || "—"}
              </div>
            )}
          </section>

          {/* Booking Status Control */}
          <section className="rounded-lg border border-[#E5E4DF] bg-white p-5">
            <div className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-[#2F4F46]" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#2F4F46]">
                Booking Status &amp; Follow-Up Suppression
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#4B5563]">
              Current Status:{" "}
              <strong className="capitalize text-[#1C2321]">
                {lead.bookingStatus.replace("_", " ")}
              </strong>{" "}
              &bull; Follow-Up State:{" "}
              <strong className="capitalize text-[#1C2321]">
                {lead.followUpStatus.replace("_", " ")}
              </strong>
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Marking a lead as Booked immediately cancels all pending Day 1 / Day 3 / Day 7 follow-ups.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyAction !== null || lead.bookingStatus === "booked"}
                onClick={() => void changeBookingStatus("booked")}
                className="rounded-md bg-[#2F4F46] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#233C35] disabled:opacity-50"
              >
                Mark as Booked
              </button>
              <button
                type="button"
                disabled={busyAction !== null || lead.bookingStatus === "not_booked"}
                onClick={() => void changeBookingStatus("not_booked")}
                className="rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2 text-xs font-semibold text-[#374151] hover:bg-[#FAF9F6] disabled:opacity-50"
              >
                Mark Not Booked
              </button>
              <button
                type="button"
                disabled={busyAction !== null || lead.bookingStatus === "cancelled"}
                onClick={() => void changeBookingStatus("cancelled")}
                className="rounded-md border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Mark Cancelled
              </button>
            </div>

            {lead.visitReminders && lead.visitReminders.length > 0 && (
              <div className="mt-4 border-t border-[#F0EFEA] pt-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2F4F46]">
                  In-Home Visit Reminders (Email · SMS after carrier approval)
                </p>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {lead.visitReminders.map((rem) => (
                    <li
                      key={rem.id}
                      className="flex items-center justify-between gap-2 rounded border border-[#F0EFEA] bg-[#FAF9F6] px-2.5 py-1.5"
                    >
                      <div>
                        <span className="font-medium text-[#1C2321]">
                          {rem.reminderType === "visit_reminder_24h"
                            ? "24-Hour Reminder"
                            : "2-Hour Reminder"}
                        </span>{" "}
                        <span className="text-[#6B7280]">
                          ({rem.channel}) · {new Date(rem.scheduledAt).toLocaleString()}
                        </span>
                      </div>
                      <span className="rounded border border-[#E5E4DF] bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-[#374151]">
                        {rem.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Integration Deliveries */}
          <section className="rounded-lg border border-[#E5E4DF] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#2F4F46]">
                Integration Deliveries
              </h2>
              <Link href="/admin/settings" className="text-xs font-medium text-[#2F4F46] hover:underline">
                Manage Routing
              </Link>
            </div>
            {!lead.integrationDeliveries || lead.integrationDeliveries.length === 0 ? (
              <p className="mt-3 text-xs text-[#6B7280]">No outbound deliveries logged yet.</p>
            ) : (
              <ul className="mt-3 space-y-2.5 text-xs">
                {lead.integrationDeliveries.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-start justify-between gap-2 rounded border border-[#F0EFEA] bg-[#FAF9F6] p-2.5"
                  >
                    <div>
                      <p className="font-semibold capitalize text-[#1C2321]">
                        {d.destinationType.replace("_", " ")}
                      </p>
                      <p className="text-[#6B7280]">
                        Attempts: {d.attempts}/{d.maxAttempts}
                        {d.httpStatus ? ` • HTTP ${d.httpStatus}` : ""}
                        {d.externalReference ? ` • ${d.externalReference}` : ""}
                      </p>
                      {d.errorMessage && <p className="mt-0.5 text-red-700">{d.errorMessage}</p>}
                    </div>
                    <span className="rounded border border-[#E5E4DF] bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-[#374151]">
                      {d.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Activity History */}
          <section className="rounded-lg border border-[#E5E4DF] bg-white p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#2F4F46]">
              Activity History
            </h2>
            <ul className="mt-3 space-y-3">
              {lead.activityLogs.map((item) => (
                <li key={item.id} className="border-l-2 border-[#C9D8D2] pl-3 text-xs">
                  <p className="font-medium text-[#1C2321]">{item.description}</p>
                  <p className="mt-0.5 text-[#6B7280]">
                    {item.action} &bull; {new Date(item.createdAt).toLocaleString()}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right: Scheduled Follow-Ups + Email History & Preview */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-lg border border-[#E5E4DF] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#2F4F46]">
                Scheduled Follow-Ups (Day 1 / Day 3 / Day 7)
              </h2>
              <span className="rounded bg-[#EEF3F1] px-2 py-0.5 text-[11px] font-medium text-[#2F4F46]">
                Durable PostgreSQL Scheduler
              </span>
            </div>

            <div className="mt-4 divide-y divide-[#F0EFEA]">
              {lead.scheduledFollowUps.map((job) => (
                <div
                  key={job.id}
                  className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#1C2321]">
                      Day {job.sequenceDay} Follow-Up{" "}
                      <span className="ml-2 rounded border border-[#E5E4DF] bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-medium uppercase text-[#374151]">
                        {job.status}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-[#6B7280]">
                      Scheduled (UTC): {new Date(job.scheduledAt).toUTCString()}
                      {job.sentAt ? ` • Sent: ${new Date(job.sentAt).toLocaleString()}` : ""}
                    </p>
                    {job.errorMessage && (
                      <p className="mt-0.5 text-xs text-amber-800">{job.errorMessage}</p>
                    )}
                  </div>

                  {job.status === "pending" && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void simulateFollowUp(job.sequenceDay)}
                      className="inline-flex items-center gap-1.5 self-start rounded-md border border-[#C9D8D2] bg-[#EEF3F1] px-3 py-1.5 text-xs font-semibold text-[#2F4F46] hover:bg-[#DFEBE6] disabled:opacity-50 sm:self-center"
                    >
                      <Play className="h-3 w-3" />
                      {busyAction === `sim:${job.sequenceDay}`
                        ? "Running..."
                        : `Demo: Trigger Day ${job.sequenceDay}`}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-[#E5E4DF] bg-white p-5">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#2F4F46]" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[#2F4F46]">
                Email Delivery Log &amp; Rendered Preview
              </h2>
            </div>

            {lead.emailLogs.length === 0 ? (
              <p className="mt-4 text-sm text-[#6B7280]">No emails logged yet.</p>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {lead.emailLogs.map((log) => (
                    <button
                      key={log.id}
                      type="button"
                      onClick={() => setPreviewEmailId(log.id)}
                      className={`rounded-md border px-3 py-1.5 text-left text-xs transition ${
                        activePreviewEmail?.id === log.id
                          ? "border-[#2F4F46] bg-[#EEF3F1] font-semibold text-[#1C2321]"
                          : "border-[#E5E4DF] bg-white text-[#4B5563] hover:bg-[#FAF9F6]"
                      }`}
                    >
                      <div className="capitalize">{log.emailType.replaceAll("_", " ")}</div>
                      <div className="text-[10px] text-[#6B7280]">{log.status}</div>
                    </button>
                  ))}
                </div>

                {activePreviewEmail && (
                  <div className="overflow-hidden rounded-lg border border-[#E5E4DF]">
                    <div className="border-b border-[#E5E4DF] bg-[#FAF9F6] px-4 py-3 text-xs text-[#374151]">
                      <div>
                        <strong>Subject:</strong> {activePreviewEmail.subject}
                      </div>
                      <div className="mt-1">
                        <strong>To:</strong> {activePreviewEmail.recipient} &bull;{" "}
                        <strong>Category:</strong> {activePreviewEmail.category} &bull;{" "}
                        <strong>Status:</strong> {activePreviewEmail.status}
                      </div>
                      {activePreviewEmail.providerMessageId && (
                        <div className="mt-1 font-mono text-[11px] text-[#6B7280]">
                          Message ID: {activePreviewEmail.providerMessageId}
                        </div>
                      )}
                      {activePreviewEmail.errorMessage && (
                        <div className="mt-1 text-red-700">
                          Error: {activePreviewEmail.errorMessage}
                        </div>
                      )}
                    </div>
                    {activePreviewEmail.htmlBody ? (
                      <iframe
                        title={`Email preview: ${activePreviewEmail.subject}`}
                        srcDoc={activePreviewEmail.htmlBody}
                        sandbox=""
                        className="h-[460px] w-full bg-white"
                      />
                    ) : (
                      <p className="p-4 text-xs text-[#6B7280]">No HTML preview stored.</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
