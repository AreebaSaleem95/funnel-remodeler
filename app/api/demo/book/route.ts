import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { updateLeadBookingStatus } from "@/lib/booking";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const demoBookSchema = z.object({
  leadId: z.string().trim().min(5),
  slotLabel: z.string().trim().min(3).max(120),
  visitScheduledAt: z.string().datetime().optional(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = demoBookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Select a valid lead and consultation slot." }, { status: 400 });
  }

  const lead = await prisma.lead.findUnique({
    where: { id: parsed.data.leadId },
    include: { tenant: { select: { id: true, isDemo: true, isActive: true, name: true } } },
  });

  if (!lead || !lead.tenant.isActive || !lead.tenant.isDemo) {
    return NextResponse.json(
      { error: "Demo booking simulator is available only for active demo leads." },
      { status: 403 },
    );
  }

  const visitScheduledAt = parsed.data.visitScheduledAt
    ? new Date(parsed.data.visitScheduledAt)
    : new Date(Date.now() + 48 * 60 * 60 * 1000);

  const externalBookingId = `demo_cal_${lead.id}_${crypto.randomBytes(3).toString("hex")}`;
  const updated = await updateLeadBookingStatus({
    tenantId: lead.tenant.id,
    leadId: lead.id,
    bookingStatus: "booked",
    provider: "cal_com",
    externalBookingId,
    visitScheduledAt,
    notes: `[DEMO CAL.COM] Homeowner selected slot: ${parsed.data.slotLabel}`,
  });

  if (!updated) {
    return NextResponse.json({ error: "Could not confirm demo booking." }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    leadId: lead.id,
    bookingStatus: updated.lead.bookingStatus,
    suppressedCount: updated.suppressedCount,
    remindersScheduled: updated.visitReminders.filter((r) => r.status === "pending").length,
    visitConfirmationSent: Boolean(updated.visitConfirmationEmail?.success),
    slotLabel: parsed.data.slotLabel,
  });
}
