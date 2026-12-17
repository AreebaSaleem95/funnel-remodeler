/**
 * Secure One-Time Admin Setup & Password Reset CLI.
 *
 * Reads credentials exclusively from environment variables — never hardcodes passwords
 * and never prints passwords or password hashes to stdout/stderr.
 *
 * Usage (PowerShell):
 *   $env:ADMIN_EMAIL="admin@oaklinekitchenbath.example.com"
 *   $env:ADMIN_PASSWORD="<strong-password-12+-chars>"
 *   $env:ADMIN_TENANT_SLUG="oakline-kitchen-bath"   # optional, defaults to DEFAULT_TENANT_SLUG
 *   npm run admin:set-password
 */

import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../lib/auth/session";
import { isPlaceholderValue } from "../lib/config";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_EMAIL || process.env.SEED_ADMIN_EMAIL || "")
    .trim()
    .toLowerCase();
  const password = (process.env.ADMIN_PASSWORD || process.env.SEED_ADMIN_PASSWORD || "").trim();
  const tenantSlug = (
    process.env.ADMIN_TENANT_SLUG ||
    process.env.DEFAULT_TENANT_SLUG ||
    "oakline-kitchen-bath"
  )
    .trim()
    .toLowerCase();
  const name = (process.env.ADMIN_NAME || "Tenant Administrator").trim();

  if (!email || !email.includes("@")) {
    throw new Error("Set ADMIN_EMAIL to a valid email address before running this command.");
  }
  if (password.length < 12 || isPlaceholderValue(password)) {
    throw new Error(
      "Set ADMIN_PASSWORD to a strong non-placeholder password (minimum 12 characters).",
    );
  }

  const tenant = await prisma.tenant.findUnique({ where: { slug: tenantSlug } });
  if (!tenant) {
    throw new Error(`Tenant with slug '${tenantSlug}' was not found in the database.`);
  }

  const existing = await prisma.adminUser.findUnique({ where: { email } });
  const passwordHash = hashPassword(password);

  if (existing) {
    if (existing.tenantId !== tenant.id) {
      throw new Error(
        `Admin account '${email}' belongs to a different tenant; refusing cross-tenant update.`,
      );
    }
    await prisma.adminUser.update({
      where: { id: existing.id },
      data: { passwordHash, isActive: true },
    });
    console.log(`Updated password for existing admin '${email}' on tenant '${tenant.slug}'.`);
  } else {
    await prisma.adminUser.create({
      data: {
        tenantId: tenant.id,
        email,
        name,
        passwordHash,
        role: "owner",
        isActive: true,
      },
    });
    console.log(`Created admin account '${email}' on tenant '${tenant.slug}'.`);
  }
}

main()
  .catch((err) => {
    console.error("Admin setup error:", err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
