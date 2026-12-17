import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { classifyDatabaseError, prisma } from "@/lib/db";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  let tenant;
  try {
    tenant = await prisma.tenant.findUnique({
      where: { id: session.tenantId },
      select: { id: true, name: true, slug: true, isDemo: true, bookingUrl: true },
    });
  } catch (err) {
    const dbInfo = classifyDatabaseError(err);
    console.error(
      `[GET /api/auth/me] Database error (code=${dbInfo.code}, name=${dbInfo.name}).`,
    );
    return NextResponse.json(
      { authenticated: false, error: "Database unavailable while loading session." },
      { status: 503 },
    );
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: session.userId,
      email: session.email,
      name: session.name,
      role: session.role,
      tenantId: session.tenantId,
    },
    tenant,
  });
}
