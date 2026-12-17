"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, CheckCircle2, Clock } from "lucide-react";

interface OptionalTimePickerProps {
  leadId?: string;
  tenantName: string;
  primaryColor: string;
  bookingUrl: string;
  isDemo: boolean;
}

function buildDemoSlots(): Array<{ label: string; iso: string }> {
  const now = Date.now();
  const h = 60 * 60 * 1000;
  return [
    { label: "In 2 Days · 10:00 AM CT", iso: new Date(now + 48 * h).toISOString() },
    { label: "In 2 Days · 2:00 PM CT", iso: new Date(now + 52 * h).toISOString() },
    { label: "In 3 Days · 11:00 AM CT", iso: new Date(now + 72 * h).toISOString() },
    { label: "In 3 Days · 4:00 PM CT", iso: new Date(now + 77 * h).toISOString() },
  ];
}

export function OptionalTimePicker({
  leadId,
  tenantName,
  primaryColor,
  bookingUrl,
  isDemo,
}: OptionalTimePickerProps) {
  const [slots] = useState(buildDemoSlots);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState<{
    slotLabel: string;
    remindersScheduled: number;
  } | null>(null);

  async function handleBookDemoSlot() {
    if (!leadId) return;
    const chosen = slots[selectedIndex];
    setSubmitting(true);
    setError(null);
    try {
      const resp = await fetch("/api/demo/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId,
          slotLabel: chosen.label,
          visitScheduledAt: chosen.iso,
        }),
      });
      const json = (await resp.json()) as {
        error?: string;
        slotLabel?: string;
        remindersScheduled?: number;
      };
      if (!resp.ok) {
        throw new Error(json.error || "Could not book this time slot.");
      }
      setBooked({
        slotLabel: json.slotLabel || chosen.label,
        remindersScheduled: json.remindersScheduled ?? 2,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not book this time slot.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mt-8 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] p-6">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
        <Calendar className="h-4 w-4" />
        Optional
      </div>
      <h2 className="mt-1.5 text-lg font-semibold text-[#1C2321]">Or pick a time yourself</h2>
      <p className="mt-1 text-sm text-[#4B5563]">
        Prefer not to wait for our call? Choose a convenient window for your free in-home design
        visit and we&apos;ll send your confirmation plus 24-hour and 2-hour email reminders.
      </p>

      {booked ? (
        <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            Visit booked for {booked.slotLabel}
          </div>
          <p className="mt-1 text-xs text-emerald-900">
            Confirmation email sent and {booked.remindersScheduled} reminder email(s) scheduled
            (24 hours and 2 hours before your visit with {tenantName}).
          </p>
        </div>
      ) : isDemo && leadId ? (
        <div className="mt-4 space-y-3">
          {error && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {slots.map((slot, idx) => (
              <button
                key={slot.label}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={`flex items-center gap-2 rounded-md border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                  selectedIndex === idx
                    ? "border-[#2F4F46] bg-[#EEF3F1] text-[#1C2321]"
                    : "border-[#D4D4CE] bg-white text-[#374151] hover:bg-white/80"
                }`}
              >
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#2F4F46]" />
                {slot.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleBookDemoSlot()}
            className="rounded-md px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
            style={{ backgroundColor: primaryColor }}
          >
            {submitting ? "Booking Visit..." : "Book This Design Visit Time"}
          </button>
        </div>
      ) : (
        <div className="mt-4">
          <a
            href={bookingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-md border border-[#2F4F46] bg-white px-5 py-2.5 text-sm font-semibold text-[#2F4F46] transition hover:bg-[#EEF3F1]"
          >
            <Calendar className="h-4 w-4" />
            Pick a Time on Our Calendar
          </a>
        </div>
      )}

      {isDemo && leadId && (
        <div className="mt-4 border-t border-[#E5E4DF] pt-3">
          <Link
            href={`/admin/leads/${leadId}`}
            className="text-xs font-semibold text-[#2F4F46] hover:underline"
          >
            Inspect Lead, Visit Confirmation &amp; 24h/2h Reminders in Admin Demo &rarr;
          </Link>
        </div>
      )}
    </section>
  );
}
