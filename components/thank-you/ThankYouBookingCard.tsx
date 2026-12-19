"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, ExternalLink, PhoneCall } from "lucide-react";
import { buildCalBookingUrl, isExternalBookingUrl } from "@/lib/booking-url";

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
        leadId,
      }),
    [bookingUrl, prefill.name, prefill.email, leadId],
  );
  const externalBooking = isExternalBookingUrl(calHref);

  return (
    <div className="mt-8 space-y-5">
      {/* Two Clear Next Steps (Option 2 houses the Schedule Your Consultation button directly) */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col justify-between rounded-xl border border-[#E5E4DF] bg-[#FAF9F6] p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2F4F46] text-[11px] text-white">
                1
              </span>
              Option 1
            </div>
            <h2 className="mt-3 flex items-start gap-2 text-base font-semibold leading-snug text-[#1C2321]">
              <PhoneCall className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4F46]" aria-hidden="true" />
              <span>We&apos;ll contact you in the next 5 minutes to book your free design visit</span>
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
              Our project coordinator at <strong>{tenantName}</strong> is reviewing your request and
              will reach out shortly from <strong>{tenantPhone}</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#2F4F46]/30 bg-[#EEF3F1]/60 p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2F4F46] text-[11px] text-white">
                2
              </span>
              Option 2
            </div>
            <h2 className="mt-3 flex items-start gap-2 text-base font-semibold leading-snug text-[#1C2321]">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4F46]" aria-hidden="true" />
              <span>Schedule a consultation call yourself</span>
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
              Choose a convenient time from our calendar right now to discuss your requirements,
              timeline, and next steps.
            </p>
          </div>

          <div className="mt-5">
            {externalBooking ? (
              <a
                href={calHref}
                target="_blank"
                rel="noopener noreferrer"
                data-cal-booking-cta="thank-you"
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-95"
                style={{ backgroundColor: primaryColor }}
              >
                <Calendar className="h-4 w-4" aria-hidden="true" />
                Schedule Your Consultation
                <ExternalLink className="h-3.5 w-3.5 opacity-90" aria-hidden="true" />
              </a>
            ) : (
              <Link
                href={calHref}
                data-cal-booking-cta="thank-you"
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-95"
                style={{ backgroundColor: primaryColor }}
              >
                <Calendar className="h-4 w-4" aria-hidden="true" />
                Schedule Your Consultation
              </Link>
            )}
            <p className="mt-2 text-xs text-[#5C6662]">
              {externalBooking
                ? "Opens booking calendar in a new tab · Confirmed once selected."
                : "Pick your preferred date and time on our live calendar · Instant confirmation."}
            </p>
          </div>
        </div>
      </div>

      {isDemo && leadId && (
        <div className="border-t border-[#F0EFEA] pt-3">
          <Link
            href={`/admin/leads/${leadId}`}
            className="text-xs font-semibold text-[#2F4F46] hover:underline"
          >
            Inspect Lead, Welcome Email &amp; Owner Alerts in Admin Demo &rarr;
          </Link>
        </div>
      )}
    </div>
  );
}
