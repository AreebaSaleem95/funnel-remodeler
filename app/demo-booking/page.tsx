import Link from "next/link";
import { DemoBookingClient } from "@/components/demo/DemoBookingClient";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { classifyDatabaseError, prisma } from "@/lib/db";
import { resolveTenantBySlugSafe, toPublicTenantConfig } from "@/lib/tenant/resolver";

export const dynamic = "force-dynamic";

export default async function DemoBookingPage(props: {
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
        bookingUrl: "https://cal.com/oakline-kitchen-bath/design-consultation",
        phone: "(512) 555-0194",
        serviceArea: "Greater Austin & Central Texas",
        isDemo: false,
      };

  const leadId = (searchParams.leadId || "").trim();
  let lead: { id: string; fullName: string } | null = null;
  if (leadId && tenant.isDemo) {
    try {
      lead = await prisma.lead.findFirst({
        where: { id: leadId, tenantId: tenant.id },
        select: { id: true, fullName: true },
      });
    } catch (err) {
      const info = classifyDatabaseError(err);
      console.error(`[demo-booking] Lead lookup unavailable (code=${info.code}).`);
      lead = null;
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} />
      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-14 sm:px-6">
        {lead ? (
          <DemoBookingClient
            leadId={lead.id}
            leadName={lead.fullName}
            tenantName={tenant.name}
            primaryColor={tenant.primaryColor}
          />
        ) : (
          <div className="w-full rounded-xl border border-[#E5E4DF] bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-semibold text-[#1C2321]">Demo Consultation Booking</h1>
            <p className="mt-2 text-sm text-[#4B5563]">
              Submit a quote request first so we can link your consultation booking to your lead record.
            </p>
            <Link
              href="/quote"
              className="mt-5 inline-block rounded-md bg-[#2F4F46] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Start a Quote Request
            </Link>
          </div>
        )}
      </main>
      <SiteFooter tenant={tenant} />
    </div>
  );
}
