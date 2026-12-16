import Link from "next/link";
import { Calendar, CheckCircle2, Mail } from "lucide-react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { resolveTenantBySlug, toPublicTenantConfig } from "@/lib/tenant/resolver";

export const dynamic = "force-dynamic";

export default async function ThankYouPage(props: {
  searchParams: Promise<{ leadId?: string; name?: string; bookingUrl?: string }>;
}) {
  const searchParams = await props.searchParams;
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

  const firstName = (searchParams.name || "there").trim().split(/\s+/)[0] || "there";
  const bookingUrl = searchParams.bookingUrl || tenant.bookingUrl;
  const leadId = searchParams.leadId;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} />

      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-16 sm:px-6">
        <div className="w-full rounded-xl border border-[#E5E4DF] bg-white p-8 shadow-sm sm:p-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF3F1] text-[#2F4F46]">
            <CheckCircle2 className="h-6 w-6" />
          </div>

          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#1C2321] sm:text-3xl">
            Thank you, {firstName}. Your quote request has been received.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
            Our team at <strong>{tenant.name}</strong> has logged your remodeling details and sent a confirmation email with your consultation scheduling link.
          </p>

          {leadId && (
            <p className="mt-4 inline-block rounded border border-[#E5E4DF] bg-[#FAF9F6] px-3 py-1.5 font-mono text-xs text-[#374151]">
              Reference ID: {leadId}
            </p>
          )}

          <div className="mt-7 space-y-3 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] p-5 text-sm text-[#374151]">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4F46]" />
              <p>
                <strong>Confirmation Email Sent:</strong> Check your inbox for your project summary and next-step checklist.
              </p>
            </div>
            <div className="flex items-start gap-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4F46]" />
              <p>
                <strong>Book Your Consultation Now:</strong> Pick a 20-minute slot to review scope, budget range, and timeline directly with our project coordinator.
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {tenant.isDemo && leadId ? (
              <Link
                href={`/demo-booking?leadId=${encodeURIComponent(leadId)}&name=${encodeURIComponent(firstName)}`}
                className="rounded-md px-5 py-3 text-sm font-semibold text-white transition hover:opacity-95"
                style={{ backgroundColor: tenant.primaryColor }}
              >
                Book Your Free Consultation
              </Link>
            ) : (
              <a
                href={bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md px-5 py-3 text-sm font-semibold text-white transition hover:opacity-95"
                style={{ backgroundColor: tenant.primaryColor }}
              >
                Book Your Free Consultation
              </a>
            )}
            <Link
              href="/"
              className="rounded-md border border-[#D4D4CE] bg-white px-5 py-3 text-sm font-semibold text-[#1C2321] transition hover:bg-[#FAF9F6]"
            >
              Return to Home
            </Link>
            {tenant.isDemo && leadId && (
              <Link
                href={`/admin/leads/${leadId}`}
                className="rounded-md border border-[#C9D8D2] bg-[#EEF3F1] px-4 py-3 text-sm font-medium text-[#2F4F46] transition hover:bg-[#E1ECE7]"
              >
                Inspect Lead in Admin Demo
              </Link>
            )}
          </div>
        </div>
      </main>

      <SiteFooter tenant={tenant} />
    </div>
  );
}
