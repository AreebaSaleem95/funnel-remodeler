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
  const firstName = rawName ? rawName.split(/\s+/)[0] : "";
  const bookingUrl = resolveConsultationBookingUrl(tenant.bookingUrl);
  const leadId = searchParams.leadId;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} />

      <main className="mx-auto flex w-full max-w-3xl flex-1 items-center px-4 py-12 sm:px-6 sm:py-16">
        <div className="w-full rounded-2xl border border-[#E5E4DF] bg-white p-6 shadow-sm sm:p-10">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EEF3F1] text-[#2F4F46]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
                Request Confirmed{firstName ? ` · Hi ${firstName}` : ""}
              </p>
              {leadId && (
                <p className="mt-0.5 font-mono text-xs text-[#6B7280]">Reference ID: {leadId}</p>
              )}
            </div>
          </div>

          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#1C2321] sm:text-3xl">
            Thank You! Your Project Request Has Been Received.
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#4B5563]">
            Our team will review your project details and contact you shortly.
          </p>

          <ThankYouBookingCard
            leadId={leadId}
            initialName={rawName || undefined}
            tenantName={tenant.name}
            tenantPhone={tenant.phone}
            primaryColor={tenant.primaryColor}
            bookingUrl={bookingUrl}
            isDemo={tenant.isDemo}
          />

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center rounded-md border border-[#D4D4CE] bg-white px-5 py-2.5 text-sm font-semibold text-[#1C2321] transition hover:bg-[#FAF9F6]"
            >
              Return to Home
            </Link>
            <Link
              href="/v2"
              className="inline-flex min-h-[44px] items-center rounded-md border border-[#E5E4DF] bg-[#FAF9F6] px-5 py-2.5 text-sm font-medium text-[#374151] transition hover:bg-[#F0EFEA]"
            >
              Explore Version 2 Showcase
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter tenant={tenant} />
    </div>
  );
}
