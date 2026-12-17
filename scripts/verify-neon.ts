/**
 * Non-destructive Neon PostgreSQL Connectivity, Schema & CRUD Verification Script.
 *
 * Usage:
 *   npm run db:verify-neon
 *
 * Verifies:
 *  1. PostgreSQL connection & version (without printing credentials or connection strings).
 *  2. Presence of all 9 expected application tables.
 *  3. Applied Prisma migrations count.
 *  4. Safe Create -> Read -> Update -> Delete verification inside a rolled-back transaction
 *     (zero test rows left behind in production).
 */

import { PrismaClient } from "@prisma/client";

const EXPECTED_TABLES = [
  "tenants",
  "leads",
  "scheduled_follow_ups",
  "email_logs",
  "bookings",
  "visit_reminders",
  "activity_logs",
  "admin_users",
  "integration_deliveries",
];

async function main() {
  const dbUrl = (process.env.DATABASE_URL || "").trim();
  const directUrl = (process.env.DIRECT_URL || "").trim();

  if (!dbUrl) {
    console.error("FAIL: DATABASE_URL is not set.");
    process.exit(1);
  }

  const isNeonHost = dbUrl.includes("neon.tech");
  const hasSsl = dbUrl.includes("sslmode=require");
  console.log(
    `Connection config: hostType=${isNeonHost ? "neon_postgresql" : "postgresql"}, sslmodeRequire=${hasSsl}, directUrlSet=${Boolean(directUrl)}`,
  );

  const prisma = new PrismaClient();
  try {
    // 1. Connectivity & version
    const versionRows = await prisma.$queryRaw<Array<{ version: string; current_database: string }>>`
      SELECT version(), current_database()
    `;
    const dbName = versionRows[0]?.current_database || "unknown";
    const pgVersion = (versionRows[0]?.version || "").split(" ").slice(0, 2).join(" ");
    console.log(`PASS [1/4] Connected to database "${dbName}" (${pgVersion})`);

    // 2. Verify all expected tables exist
    const tableRows = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    `;
    const existing = new Set(tableRows.map((r) => r.tablename));
    const missing = EXPECTED_TABLES.filter((t) => !existing.has(t));
    if (missing.length > 0) {
      throw new Error(`Missing expected tables: ${missing.join(", ")}. Run 'npx prisma migrate deploy'.`);
    }
    console.log(`PASS [2/4] All ${EXPECTED_TABLES.length} expected tables exist.`);

    // 3. Verify applied migrations & live record counts
    const migrations = await prisma.$queryRaw<Array<{ migration_name: string; finished_at: Date | null }>>`
      SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY started_at ASC
    `;
    const pendingMigrations = migrations.filter((m) => !m.finished_at);
    if (pendingMigrations.length > 0) {
      throw new Error(`Unfinished migrations detected: ${pendingMigrations.map((m) => m.migration_name).join(", ")}`);
    }
    const [tenantCount, leadCount, adminCount] = await Promise.all([
      prisma.tenant.count(),
      prisma.lead.count(),
      prisma.adminUser.count(),
    ]);
    console.log(
      `PASS [3/4] ${migrations.length} Prisma migration(s) applied cleanly (tenants=${tenantCount}, leads=${leadCount}, adminUsers=${adminCount}).`,
    );

    // 4. Non-destructive CRUD probe inside a transaction that always rolls back cleanly
    const ROLLBACK_SENTINEL = "__NEON_CRUD_PROBE_OK__";
    try {
      await prisma.$transaction(async (tx) => {
        const probeTenant = await tx.tenant.create({
          data: {
            name: "Neon Verification Probe",
            slug: `neon-probe-${Date.now()}`,
            ownerEmail: "probe@example.com",
            bookingUrl: "https://cal.com/probe/consult",
            senderEmail: "Probe <probe@example.com>",
          },
        });
        const fetched = await tx.tenant.findUniqueOrThrow({ where: { id: probeTenant.id } });
        if (fetched.isDemo !== false) {
          throw new Error("Expected newly created tenant to default to isDemo=false.");
        }
        const updated = await tx.tenant.update({
          where: { id: probeTenant.id },
          data: { phone: "(512) 555-0199" },
        });
        if (updated.phone !== "(512) 555-0199") {
          throw new Error("Tenant update verification failed.");
        }
        await tx.tenant.delete({ where: { id: probeTenant.id } });
        throw new Error(ROLLBACK_SENTINEL);
      });
    } catch (err) {
      if (!(err instanceof Error && err.message === ROLLBACK_SENTINEL)) {
        throw err;
      }
    }
    console.log("PASS [4/4] Transactional Create/Read/Update/Delete probe succeeded (zero test rows retained).");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Neon verification FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
