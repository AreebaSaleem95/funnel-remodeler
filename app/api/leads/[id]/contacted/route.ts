import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { markLeadAsContacted } from "@/lib/notifications/owner-alerts";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  const result = await markLeadAsContacted({
    tenantId: session.tenantId,
    leadId: id,
    actorId: session.userId,
  });

  if (!result) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    alreadyContacted: result.alreadyContacted,
    contactedAt: result.lead.contactedAt,
  });
}
