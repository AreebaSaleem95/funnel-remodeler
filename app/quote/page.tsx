import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { QuoteRequestForm } from "@/components/quote-form/QuoteRequestForm";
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
        bookingUrl: "https://cal.com/oakline-kitchen-bath/design-consultation",
        phone: "(512) 555-0194",
        serviceArea: "Greater Austin & Central Texas",
        isDemo: false,
      };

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
              Answer 3 quick questions about your kitchen or bathroom project. We&apos;ll call or
              text you in the next few minutes to schedule your free in-home design visit.
            </p>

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
