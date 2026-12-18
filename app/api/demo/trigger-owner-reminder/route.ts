import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { processUncontactedOwnerReminders } from "@/lib/notifications/owner-alerts";

const triggerSchema = z.object({
  leadId: z.string().trim().min(5),
});

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const tenant = await prisma.tenant.findUnique({ where: { id: session.tenantId } });
  if (!tenant?.isDemo) {
    return NextResponse.json(
      { error: "Demo reminder trigger is only enabled on demo tenants." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = triggerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid leadId." }, { status: 400 });
  }

  const stats = await processUncontactedOwnerReminders({
    tenantId: session.tenantId,
    leadId: parsed.data.leadId,
    bypassTenMinuteDelay: true,
  });

  return NextResponse.json({ success: true, stats });
}
