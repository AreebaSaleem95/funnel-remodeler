import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  const lead = await prisma.lead.findFirst({
    where: { id, tenantId: session.tenantId },
    include: {
      tenant: {
        select: { id: true, name: true, slug: true, bookingUrl: true, isDemo: true },
      },
      scheduledFollowUps: {
        orderBy: { sequenceDay: "asc" },
      },
      emailLogs: {
        orderBy: { createdAt: "desc" },
      },
      bookings: {
        orderBy: { createdAt: "desc" },
      },
      visitReminders: {
        orderBy: { scheduledAt: "asc" },
      },
      integrationDeliveries: {
        orderBy: { createdAt: "desc" },
      },
      activityLogs: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!lead) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  return NextResponse.json({ lead });
}
