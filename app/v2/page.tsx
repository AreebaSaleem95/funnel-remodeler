import type { Metadata } from "next";
import { EditorialLandingV2 } from "@/components/v2/EditorialLandingV2";
import { DEFAULT_CAL_BOOKING_URL } from "@/lib/booking-url";
import { resolveTenantBySlugSafe, toPublicTenantConfig } from "@/lib/tenant/resolver";
import "./v2.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Oakline Kitchen & Bath | Version 2 Editorial Showcase",
  description:
    "Kitchen and bathroom remodeling: scroll-built design concept, interactive cabinet finishes, stone, joinery, and instant quote request.",
};

export default async function Version2HomePage() {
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
        serviceArea: "Austin, TX",
        isDemo: false,
      };

  return <EditorialLandingV2 tenant={tenant} />;
}
