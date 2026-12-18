import { NextResponse } from "next/server";
import {
  getAppConfig,
  isPlaceholderValue,
  isSmtpConfigured,
  isValidProductionSecret,
  resolveEmailDeliveryMode,
} from "@/lib/config";
import { classifyDatabaseError, prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = getAppConfig();
  const rawDbUrl = (process.env.DATABASE_URL || "").trim();
  const databaseConfigured = Boolean(rawDbUrl) && !isPlaceholderValue(rawDbUrl);
  const sessionConfigured = !config.isProduction || isValidProductionSecret(config.sessionSecret, 32);
  const emailMode = resolveEmailDeliveryMode(config);
  const smtpConfigured = isSmtpConfigured(config);

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    const info = classifyDatabaseError(err);
    console.error(
      `[GET /api/health] Database connection check failed (code=${info.code}, name=${info.name}, databaseConfigured=${databaseConfigured}).`,
    );
    return NextResponse.json(
      {
        status: "degraded",
        database: "unavailable",
        databaseConfigured,
        schemaReady: false,
        sessionConfigured,
        errorCode: info.code,
        emailMode,
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }

  try {
    const [tenantCount, adminCount] = await Promise.all([
      prisma.tenant.count(),
      prisma.adminUser.count(),
      prisma.visitReminder.count(),
    ]);
    return NextResponse.json({
      status: "healthy",
      database: "connected",
      databaseConfigured,
      schemaReady: true,
      seeded: tenantCount > 0 && adminCount > 0,
      sessionConfigured,
      smtpConfigured,
      senderEmail: config.smtpFromEmail,
      emailMode,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const info = classifyDatabaseError(err);
    console.error(
      `[GET /api/health] Database schema check failed (code=${info.code}, name=${info.name}, schemaMissing=${info.isSchemaMissing}).`,
    );
    return NextResponse.json(
      {
        status: "degraded",
        database: "connected",
        databaseConfigured,
        schemaReady: false,
        seeded: false,
        sessionConfigured,
        errorCode: info.code,
        emailMode,
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
