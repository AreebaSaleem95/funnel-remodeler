import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { updateLeadBookingStatus } from "@/lib/booking";
import { bookingUpdateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = bookingUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid booking update payload.", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const result = await updateLeadBookingStatus({
    tenantId: session.tenantId,
    leadId: parsed.data.leadId,
    bookingStatus: parsed.data.bookingStatus,
    provider: "manual_admin",
    externalBookingId: parsed.data.externalBookingId,
    visitScheduledAt: parsed.data.visitScheduledAt
      ? new Date(parsed.data.visitScheduledAt)
      : undefined,
    notes: parsed.data.notes,
    actorId: session.userId,
  });

  if (!result) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    leadId: result.lead.id,
    bookingStatus: result.lead.bookingStatus,
    suppressedCount: result.suppressedCount,
    remindersScheduled: result.visitReminders.filter((r) => r.status === "pending").length,
    visitConfirmationSent: Boolean(result.visitConfirmationEmail?.success),
    duplicateWebhook: result.duplicateWebhook,
  });
}
