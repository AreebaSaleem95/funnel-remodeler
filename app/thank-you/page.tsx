import Link from "next/link";
import { CheckCircle2, PhoneCall } from "lucide-react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { OptionalTimePicker } from "@/components/thank-you/OptionalTimePicker";
import { resolveTenantBySlugSafe, toPublicTenantConfig } from "@/lib/tenant/resolver";

export const dynamic = "force-dynamic";

export default async function ThankYouPage(props: {
  searchParams: Promise<{ leadId?: string; name?: string; bookingUrl?: string }>;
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
        bookingUrl: "https://cal.com/oakline-kitchen-bath/design-consultation",
        phone: "(512) 555-0194",
        serviceArea: "Greater Austin & Central Texas",
        isDemo: false,
      };

  const firstName = (searchParams.name || "there").trim().split(/\s+/)[0] || "there";
  const bookingUrl = searchParams.bookingUrl || tenant.bookingUrl;
  const leadId = searchParams.leadId;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} />

      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-14 sm:px-6">
        <div className="w-full rounded-xl border border-[#E5E4DF] bg-white p-8 shadow-sm sm:p-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF3F1] text-[#2F4F46]">
            <CheckCircle2 className="h-6 w-6" />
          </div>

          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#1C2321] sm:text-3xl">
            Thanks, {firstName} — we&apos;ll call or text you in the next few minutes to book your
            free design visit.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
            Our project coordinator at <strong>{tenant.name}</strong> has received your project
            details and is reaching out shortly from <strong>{tenant.phone}</strong>. No email
            confirmation needed.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-md border border-[#DCE5E1] bg-[#EEF3F1] px-3.5 py-1.5 text-xs font-medium text-[#2F4F46]">
              <PhoneCall className="h-3.5 w-3.5" />
              Fast call or text within minutes
            </span>
            {leadId && (
              <span className="inline-block rounded border border-[#E5E4DF] bg-[#FAF9F6] px-3 py-1.5 font-mono text-xs text-[#374151]">
                Reference ID: {leadId}
              </span>
            )}
          </div>

          <OptionalTimePicker
            leadId={leadId}
            tenantName={tenant.name}
            primaryColor={tenant.primaryColor}
            bookingUrl={bookingUrl}
            isDemo={tenant.isDemo}
          />

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="rounded-md border border-[#D4D4CE] bg-white px-5 py-2.5 text-sm font-semibold text-[#1C2321] transition hover:bg-[#FAF9F6]"
            >
              Return to Home
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter tenant={tenant} />
    </div>
  );
}
