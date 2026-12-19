import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ThankYouBookingCard } from "@/components/thank-you/ThankYouBookingCard";
import { DEFAULT_CAL_BOOKING_URL, resolveConsultationBookingUrl } from "@/lib/booking-url";
import { resolveTenantBySlugSafe, toPublicTenantConfig } from "@/lib/tenant/resolver";

export const dynamic = "force-dynamic";

export default async function ThankYouPage(props: {
  searchParams: Promise<{ leadId?: string; name?: string }>;
}) {
  const searchParams = await props.searchParams;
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

  const rawName = (searchParams.name || "").trim();
  const bookingUrl = resolveConsultationBookingUrl(tenant.bookingUrl);
  const leadId = searchParams.leadId;

  return (
    <div className="flex min-h-screen flex-col bg-linen text-espresso">
      <SiteHeader tenant={tenant} />

      <main className="mx-auto flex w-full max-w-3xl flex-1 items-center px-page py-10 sm:py-16">
        <div className="w-full rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1 className="mt-5 font-serif text-3xl leading-tight text-espresso sm:text-4xl">
            Thank You! Your Project Request Has Been Received.
          </h1>
          <p className="mt-3 text-base leading-relaxed text-ink-soft">
            Our team will review your project details and contact you shortly.
          </p>

          <ThankYouBookingCard
            leadId={leadId}
            initialName={rawName || undefined}
            tenantName={tenant.name}
            tenantPhone={tenant.phone}
            primaryColor="#231d18"
            bookingUrl={bookingUrl}
            isDemo={tenant.isDemo}
          />

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href="/" className="btn btn-outline">
              Return to Home
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter tenant={tenant} />
    </div>
  );
}
