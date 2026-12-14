import type { PrismaClient, Tenant } from "@prisma/client";
import { getAppConfig } from "@/lib/config";
import { prisma } from "@/lib/db";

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

export function toPublicTenantConfig(tenant: Tenant): PublicTenantConfig {
  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    logo: tenant.logo,
    primaryColor: tenant.primaryColor,
    accentColor: tenant.accentColor,
    bookingUrl: tenant.bookingUrl,
    phone: tenant.phone || "(512) 555-0194",
    serviceArea: tenant.serviceArea || "Greater Austin & Central Texas (Demo Service Area)",
    isDemo: tenant.isDemo,
  };
}
