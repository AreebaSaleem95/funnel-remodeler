import { NextResponse } from "next/server";
import { canSendLiveEmails, getAppConfig, isPlaceholderValue } from "@/lib/config";
import { classifyDatabaseError, prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = getAppConfig();
  const rawDbUrl = (process.env.DATABASE_URL || "").trim();
  const databaseConfigured = Boolean(rawDbUrl) && !isPlaceholderValue(rawDbUrl);

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "healthy",
      database: "connected",
      databaseConfigured,
      emailMode: canSendLiveEmails(config) ? "live_resend" : "simulation_only",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const info = classifyDatabaseError(err);
    console.error(
      `[GET /api/health] Database check failed (code=${info.code}, name=${info.name}, databaseConfigured=${databaseConfigured}).`,
    );
    return NextResponse.json(
      {
        status: "degraded",
        database: "unavailable",
        databaseConfigured,
        errorCode: info.code,
        emailMode: canSendLiveEmails(config) ? "live_resend" : "simulation_only",
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
