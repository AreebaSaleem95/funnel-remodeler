import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { processDueFollowUps } from "@/lib/scheduler/follow-up-scheduler";

const simulateSchema = z.object({
  leadId: z.string().trim().min(5),
  sequenceDay: z.number().int().refine((d) => [1, 3, 7].includes(d), {
    message: "sequenceDay must be 1, 3, or 7.",
  }),
});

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

  const parsed = simulateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid simulation request.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: session.tenantId },
    select: { id: true, isDemo: true, isActive: true },
  });
  if (!tenant || !tenant.isActive || !tenant.isDemo) {
    return NextResponse.json(
      { error: "Follow-up simulation is restricted to demo tenants." },
      { status: 403 },
    );
  }

  const lead = await prisma.lead.findFirst({
    where: { id: parsed.data.leadId, tenantId: session.tenantId },
  });
  if (!lead) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  const stats = await processDueFollowUps({
    tenantId: session.tenantId,
    leadId: lead.id,
    forceSequenceDay: parsed.data.sequenceDay,
  });

  return NextResponse.json({
    success: true,
    leadId: lead.id,
    sequenceDay: parsed.data.sequenceDay,
    stats,
  });
}
