import { NextResponse } from "next/server";
import { canSendLiveEmails, getAppConfig } from "@/lib/config";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = getAppConfig();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "healthy",
      database: "connected",
      emailMode: canSendLiveEmails(config) ? "live_resend" : "simulation_only",
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        status: "degraded",
        database: "unavailable",
        emailMode: canSendLiveEmails(config) ? "live_resend" : "simulation_only",
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
