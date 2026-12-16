import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { resetAndSeedDemoTenant } from "@/lib/demo/seed-demo";

export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: session.tenantId },
  });

  if (!tenant || !tenant.isActive || !tenant.isDemo) {
    return NextResponse.json(
      { error: "Demo reset is strictly restricted to active demo tenants." },
      { status: 403 },
    );
  }

  const stats = await resetAndSeedDemoTenant({
    db: prisma,
    tenant,
    actorId: session.userId,
  });

  return NextResponse.json({
    success: true,
    tenantSlug: tenant.slug,
    ...stats,
  });
}
