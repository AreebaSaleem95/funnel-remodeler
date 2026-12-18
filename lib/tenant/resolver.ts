import type { PrismaClient, Tenant } from "@prisma/client";
import { resolveConsultationBookingUrl } from "@/lib/booking-url";
import { getAppConfig } from "@/lib/config";
import { classifyDatabaseError, prisma } from "@/lib/db";

export interface PublicTenantConfig {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  primaryColor: string;
  accentColor: string;
  bookingUrl: string;
  phone: string;
  serviceArea: string;
  isDemo: boolean;
}

export async function resolveTenantBySlug(
  slug?: string | null,
  db: PrismaClient = prisma,
): Promise<Tenant | null> {
  const targetSlug = (slug || getAppConfig().defaultTenantSlug).trim().toLowerCase();
  return db.tenant.findFirst({
    where: { slug: targetSlug, isActive: true },
  });
}

/**
 * Safe variant for public Server Components (`/`, `/quote`, `/v2`, `/thank-you`, `/demo-booking`).
 * Prevents an unreachable or uninitialized PostgreSQL database from crashing SSR with HTTP 500,
 * while logging a sanitized error code server-side for production diagnostics.
 */
export async function resolveTenantBySlugSafe(
  slug?: string | null,
  db: PrismaClient = prisma,
): Promise<Tenant | null> {
  try {
    return await resolveTenantBySlug(slug, db);
  } catch (err) {
    const info = classifyDatabaseError(err);
    console.error(
      `[tenant/resolver] Database lookup unavailable during SSR (code=${info.code}, name=${info.name}). Falling back to default public tenant config.`,
    );
    return null;
  }
}

export function toPublicTenantConfig(tenant: Tenant): PublicTenantConfig {
  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    logo: tenant.logo,
    primaryColor: tenant.primaryColor,
    accentColor: tenant.accentColor,
    bookingUrl: resolveConsultationBookingUrl(tenant.bookingUrl),
    phone: tenant.phone || "(512) 555-0194",
    serviceArea: tenant.serviceArea || "Greater Austin & Central Texas",
    isDemo: tenant.isDemo,
  };
}
