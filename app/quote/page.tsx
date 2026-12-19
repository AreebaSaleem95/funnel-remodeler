import Link from "next/link";
import { Calendar, ExternalLink } from "lucide-react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { QuoteRequestForm } from "@/components/quote-form/QuoteRequestForm";
import {
  DEFAULT_CAL_BOOKING_URL,
  isExternalBookingUrl,
  resolveConsultationBookingUrl,
} from "@/lib/booking-url";
import { resolveTenantBySlugSafe, toPublicTenantConfig } from "@/lib/tenant/resolver";

export const dynamic = "force-dynamic";

const FORM_REVIEWS = [
  {
    quote:
      "The in-home design visit gave us exact layout options and a clear line-item proposal before demolition even started.",
    author: "Rachel & Daniel K.",
    project: "Full Kitchen Remodel",
  },
  {
    quote:
      "They called within five minutes, measured our bathroom the next afternoon, and kept every trade right on schedule.",
    author: "Thomas W.",
    project: "Primary Bathroom Renovation",
  },
];

export default async function QuotePage() {
  const tenantRecord = await resolveTenantBySlugSafe();
  const tenant = tenantRecord
    ? toPublicTenantConfig(tenantRecord)
    : {
        id: "fallback",
        name: "Oakline Kitchen & Bath",
        slug: "oakline-kitchen-bath",
        logo: null,
        primaryColor: "#2F4F46",
        accentColor: "#1F2937",
        bookingUrl: DEFAULT_CAL_BOOKING_URL,
        phone: "(512) 555-0194",
        serviceArea: "Greater Austin & Central Texas",
        isDemo: false,
      };
  const calBookingUrl = resolveConsultationBookingUrl(tenant.bookingUrl);
  const externalBooking = isExternalBookingUrl(calBookingUrl);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2F4F46]">
              {tenant.name} · Free Offer
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#1C2321]">
              Book Your Free In-Home Design Visit
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
              Complete our quick 4-step project form to receive a tailored remodeling estimate and
              schedule your free in-home design visit.
            </p>

            <div className="mt-6 rounded-xl border border-[#DCE5E1] bg-[#EEF3F1]/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
                Let&apos;s Discuss Your Remodeling Project
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">
                Prefer to speak with an estimator right away? Choose a convenient time from our
                calendar.
              </p>
              {externalBooking ? (
                <a
                  href={calBookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cal-booking-cta="quote-sidebar"
                  className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#2F4F46] bg-white px-3.5 py-2 text-xs font-semibold text-[#2F4F46] transition hover:bg-[#FAF9F6]"
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  Book a Free Consultation
                  <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
                </a>
              ) : (
                <Link
                  href={calBookingUrl}
                  data-cal-booking-cta="quote-sidebar"
                  className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#2F4F46] bg-white px-3.5 py-2 text-xs font-semibold text-[#2F4F46] transition hover:bg-[#FAF9F6]"
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  Book a Free Consultation
                </Link>
              )}
            </div>

            <div className="mt-6 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
                Homeowner Reviews {tenant.isDemo ? "(Demo Samples)" : ""}
              </p>
              {FORM_REVIEWS.map((review) => (
                <blockquote
                  key={review.author}
                  className="rounded-xl border border-[#E5E4DF] bg-white p-4 shadow-sm"
                >
                  <p className="text-xs font-semibold text-amber-600">★★★★★ 5.0</p>
                  <p className="mt-1 text-sm leading-relaxed text-[#1C2321]">
                    &ldquo;{review.quote}&rdquo;
                  </p>
                  <footer className="mt-2 text-xs text-[#5C6662]">
                    <strong>{review.author}</strong> · {review.project}
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7">
            <QuoteRequestForm
              tenantSlug={tenant.slug}
              tenantName={tenant.name}
              primaryColor={tenant.primaryColor}
              isDemo={tenant.isDemo}
            />
          </div>
        </div>
      </main>
      <SiteFooter tenant={tenant} />
    </div>
  );
}
