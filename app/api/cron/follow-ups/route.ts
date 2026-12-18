import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAppConfig, isValidProductionSecret } from "@/lib/config";
import { processPendingDeliveries } from "@/lib/integrations/delivery-service";
import { processUncontactedOwnerReminders } from "@/lib/notifications/owner-alerts";
import { processDueFollowUps } from "@/lib/scheduler/follow-up-scheduler";
import { processDueVisitReminders } from "@/lib/scheduler/visit-reminders";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function verifyCronAuth(request: Request): boolean {
  const { cronSecret } = getAppConfig();
  if (!isValidProductionSecret(cronSecret, 16)) return false;
  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return false;
  const token = authHeader.slice(7).trim();
  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(cronSecret, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function handleCron(request: Request) {
  if (!verifyCronAuth(request)) {
    return NextResponse.json({ error: "Unauthorized cron invocation." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawBatch = Number.parseInt(searchParams.get("batchSize") || "25", 10);
  const batchSize = Number.isNaN(rawBatch) ? 25 : Math.min(Math.max(rawBatch, 1), 100);

  try {
    const [stats, deliveryStats, visitReminderStats, ownerReminderStats] = await Promise.all([
      processDueFollowUps({ batchSize }),
      processPendingDeliveries({ batchSize }),
      processDueVisitReminders({ batchSize }),
      processUncontactedOwnerReminders({ batchSize }),
    ]);
    return NextResponse.json({
      success: true,
      executedAt: new Date().toISOString(),
      stats,
      deliveryStats,
      visitReminderStats,
      ownerReminderStats,
    });
  } catch (err) {
    console.error("[cron/follow-ups] Execution failed:", err);
    return NextResponse.json(
      { error: "Follow-up scheduler execution failed." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  return handleCron(request);
}

export async function GET(request: Request) {
  return handleCron(request);
}
