"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, Clock, ExternalLink, PhoneCall } from "lucide-react";
import { buildCalBookingUrl } from "@/lib/booking-url";

interface ThankYouBookingCardProps {
  leadId?: string;
  initialName?: string;
  tenantName: string;
  tenantPhone: string;
  primaryColor: string;
  bookingUrl: string;
  isDemo: boolean;
}

interface StoredLeadPrefill {
  leadId?: string;
  fullName?: string;
  email?: string;
}

export function ThankYouBookingCard({
  leadId,
  initialName,
  tenantName,
  tenantPhone,
  primaryColor,
  bookingUrl,
  isDemo,
}: ThankYouBookingCardProps) {
  const [prefill, setPrefill] = useState<{ name?: string; email?: string }>({
    name: initialName,
  });

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem("oakline_recent_lead");
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredLeadPrefill;
      // Only use stored prefill when leadId matches (or no leadId was passed)
      if (!leadId || !parsed.leadId || parsed.leadId === leadId) {
        setPrefill({
          name: parsed.fullName || initialName,
          email: parsed.email || undefined,
        });
      }
    } catch {
      // Ignore storage access failures
    }
  }, [leadId, initialName]);

  const calHref = useMemo(
    () =>
      buildCalBookingUrl(bookingUrl, {
        name: prefill.name,
        email: prefill.email,
      }),
    [bookingUrl, prefill.name, prefill.email],
  );

  return (
    <div className="mt-8 space-y-6">
      {/* Two Clear Next Steps */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-[#E5E4DF] bg-[#FAF9F6] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2F4F46] text-[11px] text-white">
              1
            </span>
            Next Step Option 1
          </div>
          <h2 className="mt-3 flex items-center gap-2 text-base font-semibold text-[#1C2321]">
            <PhoneCall className="h-4 w-4 text-[#2F4F46]" aria-hidden="true" />
            Wait for our team to contact you
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
            Our project coordinator at <strong>{tenantName}</strong> is reviewing your project
            details and will reach out shortly from <strong>{tenantPhone}</strong>.
          </p>
        </div>

        <div className="rounded-xl border border-[#2F4F46]/30 bg-[#EEF3F1]/60 p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2F4F46] text-[11px] text-white">
              2
            </span>
            Next Step Option 2
          </div>
          <h2 className="mt-3 flex items-center gap-2 text-base font-semibold text-[#1C2321]">
            <Calendar className="h-4 w-4 text-[#2F4F46]" aria-hidden="true" />
            Schedule a consultation call yourself
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
            Want to lock in a time right now? Choose a convenient time from our calendar to discuss
            your requirements, timeline, and next steps.
          </p>
        </div>
      </div>

      {/* Prominent Cal.com Booking Card */}
      <section
        aria-labelledby="thank-you-booking-heading"
        className="rounded-xl border border-[#DCE5E1] bg-white p-6 shadow-xs sm:p-7"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
              Let&apos;s Discuss Your Remodeling Project
            </p>
            <h2
              id="thank-you-booking-heading"
              className="mt-1.5 text-xl font-semibold text-[#1C2321]"
            >
              Ready to pick a time on our calendar?
            </h2>
            <p className="mt-1.5 text-sm text-[#4B5563]">
              Choose a convenient time from our calendar.{" "}
              {prefill.email
                ? "Your name and email will be prefilled on Cal.com for faster booking."
                : "Booking is confirmed directly through Cal.com once you pick a slot."}
            </p>
          </div>

          <a
            href={calHref}
            target="_blank"
            rel="noopener noreferrer"
            data-cal-booking-cta="thank-you"
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-md px-6 py-3 text-sm font-semibold text-white transition hover:opacity-95"
            style={{ backgroundColor: primaryColor }}
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
            Schedule Your Consultation
            <ExternalLink className="h-3.5 w-3.5 opacity-90" aria-hidden="true" />
          </a>
        </div>

        <p className="mt-4 flex items-center gap-1.5 border-t border-[#F0EFEA] pt-3 text-xs text-[#6B7280]">
          <Clock className="h-3.5 w-3.5 shrink-0 text-[#2F4F46]" aria-hidden="true" />
          Opens Cal.com in a new tab · Your consultation is confirmed once booked on Cal.com.
        </p>

        {isDemo && leadId && (
          <div className="mt-3 border-t border-[#F0EFEA] pt-3">
            <Link
              href={`/admin/leads/${leadId}`}
              className="text-xs font-semibold text-[#2F4F46] hover:underline"
            >
              Inspect Lead, Visit Confirmation &amp; 24h/2h Reminders in Admin Demo &rarr;
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
