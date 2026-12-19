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
      <div className="flex min-h-screen flex-col bg-linen text-espresso">
      <SiteHeader tenant={tenant} />
      <main className="mx-auto w-full max-w-screen-xl flex-1 px-page py-10 sm:py-14">
        <div className="grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-5">
            <p className="kicker text-clay">
              {tenant.name} · Free Offer
            </p>
            <h1 className="mt-2 font-serif text-4xl leading-tight text-espresso sm:text-5xl">
              Book Your Free In-Home Design Visit
            </h1>
            <p className="mt-3 text-base leading-relaxed text-ink-soft">
              Complete our quick 4-step project form to receive a tailored remodeling estimate and
              schedule your free in-home design visit.
            </p>

            <div className="mt-6 rounded-2xl border border-line bg-white p-5 shadow-sm">
              <p className="kicker text-clay">
                Let&apos;s Discuss Your Remodeling Project
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                Prefer to speak with an estimator right away? Choose a convenient date and time on
                our live calendar.
              </p>
              {externalBooking ? (
                <a
                  href={calBookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cal-booking-cta="quote-sidebar"
                  className="btn btn-outline mt-4 min-h-[42px] px-4 text-xs sm:text-sm"
                >
                  <Calendar className="h-3.5 w-3.5 text-clay" aria-hidden="true" />
                  Book a Free Consultation
                  <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
                </a>
              ) : (
                <Link
                  href={calBookingUrl}
                  data-cal-booking-cta="quote-sidebar"
                  className="btn btn-outline mt-4 min-h-[42px] px-4 text-xs sm:text-sm"
                >
                  <Calendar className="h-3.5 w-3.5 text-clay" aria-hidden="true" />
                  Book a Free Consultation
                </Link>
              )}
            </div>

            <div className="mt-6 space-y-3">
              <p className="kicker text-clay">
                Homeowner Reviews {tenant.isDemo ? "· Demo Samples" : ""}
              </p>
              {FORM_REVIEWS.map((review) => (
                <blockquote
                  key={review.author}
                  className="rounded-2xl border border-line bg-white p-4 shadow-sm"
                >
                  <p className="text-xs font-semibold text-clay">★★★★★ 5.0</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-espresso">
                    &ldquo;{review.quote}&rdquo;
                  </p>
                  <footer className="mt-2 text-xs text-ink-soft">
                    <strong className="font-medium text-espresso">{review.author}</strong> ·{" "}
                    {review.project}
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7">
            <QuoteRequestForm
              tenantSlug={tenant.slug}
              tenantName={tenant.name}
              primaryColor="#231d18"
              isDemo={tenant.isDemo}
            />
          </div>
        </div>
      </main>
      <SiteFooter tenant={tenant} />
    </div>
  );
}
