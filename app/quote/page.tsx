import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { QuoteRequestForm } from "@/components/quote-form/QuoteRequestForm";
import { resolveTenantBySlug, toPublicTenantConfig } from "@/lib/tenant/resolver";

export const dynamic = "force-dynamic";

export default async function QuotePage() {
  const tenantRecord = await resolveTenantBySlug();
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
        serviceArea: "Greater Austin & Central Texas (Demo Service Area)",
        isDemo: true,
      };

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2F4F46]">
            {tenant.name}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#1C2321]">
            Get Your Free Remodeling Quote
          </h1>
          <p className="mt-2 text-sm text-[#4B5563]">
            Complete the project form below. We will send an immediate email confirmation with a booking link for your design consultation.
          </p>
        </div>

        <QuoteRequestForm
          tenantSlug={tenant.slug}
          primaryColor={tenant.primaryColor}
          isDemo={tenant.isDemo}
        />
      </main>
      <SiteFooter tenant={tenant} />
    </div>
  );
}
