"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, CheckCircle2, Clock } from "lucide-react";

interface DemoBookingClientProps {
  leadId: string;
  leadName: string;
  tenantName: string;
  primaryColor: string;
}

const DEMO_SLOTS = [
  "Tomorrow · 10:00 AM – 10:20 AM CT",
  "Tomorrow · 2:00 PM – 2:20 PM CT",
  "In 2 Days · 11:00 AM – 11:20 AM CT",
  "In 2 Days · 4:00 PM – 4:20 PM CT",
  "In 3 Days · 9:30 AM – 9:50 AM CT",
];

export function DemoBookingClient({
  leadId,
  leadName,
  tenantName,
  primaryColor,
}: DemoBookingClientProps) {
  const [selectedSlot, setSelectedSlot] = useState(DEMO_SLOTS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{
    slotLabel: string;
    suppressedCount: number;
  } | null>(null);

  async function handleConfirm() {
    setSubmitting(true);
    setError(null);
    try {
      const resp = await fetch("/api/demo/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, slotLabel: selectedSlot }),
      });
      const json = (await resp.json()) as {
        error?: string;
        slotLabel?: string;
        suppressedCount?: number;
      };
      if (!resp.ok) {
        throw new Error(json.error || "Could not confirm demo booking.");
      }
      setConfirmed({
        slotLabel: json.slotLabel || selectedSlot,
        suppressedCount: json.suppressedCount ?? 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm demo booking.");
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmed) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-white p-8 shadow-sm">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold text-[#1C2321]">
          Consultation Confirmed!
        </h1>
        <p className="mt-2 text-sm text-[#4B5563]">
          Your 20-minute design consultation with <strong>{tenantName}</strong> is booked for{" "}
          <strong>{confirmed.slotLabel}</strong>.
        </p>
        <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950">
          <strong>Automation Result (Live DB):</strong> Lead status updated to{" "}
          <code>booked</code> and{" "}
          <strong>{confirmed.suppressedCount} pending follow-up email(s)</strong> (Day 1 / Day 3 / Day 7) were automatically cancelled so the homeowner is never spammed after booking.
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`/admin/leads/${leadId}`}
            className="rounded-md px-5 py-2.5 text-sm font-semibold text-white"
            style={{ backgroundColor: primaryColor }}
          >
            Inspect Cancelled Follow-Ups in Admin
          </Link>
          <Link
            href="/"
            className="rounded-md border border-[#D4D4CE] bg-white px-5 py-2.5 text-sm font-semibold text-[#1C2321] hover:bg-[#FAF9F6]"
          >
            Return to Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#E5E4DF] bg-white p-8 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded bg-amber-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-950">
          DEMO CAL.COM SCHEDULER
        </span>
        <span className="font-mono text-xs text-[#6B7280]">Lead: {leadId}</span>
      </div>

      <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[#1C2321]">
        Book Your 20-Minute Remodeling Consultation
      </h1>
      <p className="mt-1.5 text-sm text-[#4B5563]">
        Hi <strong>{leadName}</strong> — pick a convenient time with{" "}
        <strong>{tenantName}</strong>. Confirming a slot triggers the same automatic follow-up cancellation as a live Cal.com webhook.
      </p>

      {error && (
        <div role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="mt-6 space-y-2.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#2F4F46]">
          <Calendar className="h-3.5 w-3.5" />
          Available Demo Consultation Slots
        </p>
        {DEMO_SLOTS.map((slot) => (
          <label
            key={slot}
            className={`flex cursor-pointer items-center justify-between rounded-lg border px-4 py-3 text-sm transition ${
              selectedSlot === slot
                ? "border-[#2F4F46] bg-[#EEF3F1] font-semibold text-[#1C2321]"
                : "border-[#E5E4DF] bg-white text-[#374151] hover:bg-[#FAF9F6]"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 text-[#2F4F46]" />
              {slot}
            </span>
            <input
              type="radio"
              name="slot"
              checked={selectedSlot === slot}
              onChange={() => setSelectedSlot(slot)}
              className="h-4 w-4 text-[#2F4F46]"
            />
          </label>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleConfirm()}
          className="rounded-md px-5 py-3 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
          style={{ backgroundColor: primaryColor }}
        >
          {submitting ? "Confirming Consultation..." : "Confirm Demo Consultation"}
        </button>
        <Link
          href={`/admin/leads/${leadId}`}
          className="rounded-md border border-[#D4D4CE] bg-white px-4 py-3 text-sm font-medium text-[#374151] hover:bg-[#FAF9F6]"
        >
          Skip &amp; Inspect Lead in Admin
        </Link>
      </div>
    </div>
  );
}
