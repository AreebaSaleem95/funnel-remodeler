import type { Metadata } from "next";
import { BookingCalendarClient } from "@/components/booking/BookingCalendarClient";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getZonedDateParts, normalizeTimezone } from "@/lib/booking-calendar";
import { DEFAULT_BOOKING_PATH } from "@/lib/booking-url";
import { resolveTenantBySlugSafe, toPublicTenantConfig } from "@/lib/tenant/resolver";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Book Your Free In-Home Design Visit | Oakline Kitchen & Bath",
  description:
    "Pick a convenient date and time on our live calendar to schedule your free in-home kitchen or bathroom design visit.",
};

export default async function BookConsultationPage(props: {
  searchParams: Promise<{ name?: string; email?: string; leadId?: string }>;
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
        primaryColor: "#231d18",
        accentColor: "#b0644a",
        bookingUrl: DEFAULT_BOOKING_PATH,
        phone: "(512) 555-0194",
        serviceArea: "Austin, TX",
        isDemo: false,
      };

  const timeZone = normalizeTimezone(tenantRecord?.timezone || "America/Chicago");
  const todayDateKey = getZonedDateParts(new Date(), timeZone).dateKey;
  const allowSunday = tenantRecord?.allowSundaySending ?? false;

  return (
    <div className="flex min-h-screen flex-col bg-linen text-espresso">
      <SiteHeader tenant={tenant} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="max-w-2xl">
          <p className="kicker text-clay">Free In-Home Design Visit</p>
          <h1 className="mt-2 font-serif text-4xl leading-tight text-espresso sm:text-5xl">
            Schedule your <em>design visit.</em>
          </h1>
          <p className="mt-3 text-base leading-relaxed text-ink-soft">
            Choose a day and time that works for you. Our estimator will come to your home, measure
            your space, review cabinet and stone samples, and prepare a clear itemized quote.
          </p>
        </div>

        <div className="mt-8">
          <BookingCalendarClient
            tenantSlug={tenant.slug}
            tenantName={tenant.name}
            tenantPhone={tenant.phone}
            serviceArea={tenant.serviceArea}
            timeZone={timeZone}
            todayDateKey={todayDateKey}
            allowSunday={allowSunday}
            isDemo={tenant.isDemo}
            initialName={(searchParams.name || "").trim() || undefined}
            initialEmail={(searchParams.email || "").trim() || undefined}
            initialLeadId={(searchParams.leadId || "").trim() || undefined}
          />
        </div>
      </main>

      <SiteFooter tenant={tenant} />
    </div>
  );
}
