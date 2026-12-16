import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  getDemoWebhookOutageMode,
  listDemoGoogleSheetRows,
  listDemoWebhookEvents,
  setDemoWebhookOutageMode,
} from "@/lib/demo/demo-integrations";
import { LEAD_SHEET_COLUMNS } from "@/lib/integrations/google-sheets";

export const dynamic = "force-dynamic";

const toggleOutageSchema = z.object({
  simulateWebhookOutage: z.boolean(),
});

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: session.tenantId },
    select: {
      id: true,
      name: true,
      slug: true,
      isDemo: true,
      googleSheetsEnabled: true,
      googleSpreadsheetId: true,
      googleSheetName: true,
      webhookEnabled: true,
      webhookUrl: true,
      followUpEmailsEnabled: true,
    },
  });

  if (!tenant || !tenant.isDemo) {
    return NextResponse.json(
      { error: "Demo API inspector is restricted to demo tenants." },
      { status: 403 },
    );
  }

  const [sheetRows, webhookEvents, simulateWebhookOutage, leadCount, bookedCount, pendingFollowUps] =
    await Promise.all([
      listDemoGoogleSheetRows(tenant.id),
      listDemoWebhookEvents(tenant.id),
      getDemoWebhookOutageMode(tenant.id),
      prisma.lead.count({ where: { tenantId: tenant.id } }),
      prisma.lead.count({ where: { tenantId: tenant.id, bookingStatus: "booked" } }),
      prisma.scheduledFollowUp.count({ where: { tenantId: tenant.id, status: "pending" } }),
    ]);

  return NextResponse.json({
    tenant,
    columns: LEAD_SHEET_COLUMNS,
    sheetRows,
    webhookEvents,
    simulateWebhookOutage,
    summary: {
      leadCount,
      bookedCount,
      pendingFollowUps,
    },
  });
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: session.tenantId },
    select: { id: true, isDemo: true },
  });
  if (!tenant || !tenant.isDemo) {
    return NextResponse.json(
      { error: "Demo API controls are restricted to demo tenants." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = toggleOutageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const enabled = await setDemoWebhookOutageMode({
    tenantId: tenant.id,
    enabled: parsed.data.simulateWebhookOutage,
    actorId: session.userId,
  });

  return NextResponse.json({ success: true, simulateWebhookOutage: enabled });
}
