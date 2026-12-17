import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  buildSessionCookieOptions,
  createSessionToken,
  verifyPassword,
} from "@/lib/auth/session";
import { classifyDatabaseError, prisma } from "@/lib/db";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import { adminLoginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip = extractClientIp(request);
  const rate = checkRateLimit(`auth:login:${ip}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid email or password format." }, { status: 400 });
  }

  let user;
  try {
    user = await prisma.adminUser.findUnique({
      where: { email: parsed.data.email },
      include: {
        tenant: { select: { id: true, name: true, slug: true, isActive: true, isDemo: true } },
      },
    });
  } catch (err) {
    const dbInfo = classifyDatabaseError(err);
    console.error(
      `[POST /api/auth/login] Database error (code=${dbInfo.code}, name=${dbInfo.name}, schemaMissing=${dbInfo.isSchemaMissing}).`,
    );
    if (dbInfo.isSchemaMissing) {
      return NextResponse.json(
        {
          error:
            "Authentication service is unavailable because database migrations have not been applied.",
        },
        { status: 503 },
      );
    }
    if (dbInfo.isDatabaseUnavailable) {
      return NextResponse.json(
        { error: "Authentication service is temporarily unavailable. Check database connection." },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Unable to complete sign-in right now. Please try again." },
      { status: 500 },
    );
  }

  if (!user || !user.isActive || !user.tenant || !user.tenant.isActive) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  if (!verifyPassword(parsed.data.password, user.passwordHash)) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  let token: string;
  try {
    token = createSessionToken({
      userId: user.id,
      tenantId: user.tenantId,
      email: user.email,
      name: user.name,
      role: user.role,
    });
  } catch (err) {
    console.error("[POST /api/auth/login] Session token configuration error:", err);
    return NextResponse.json(
      { error: "Server session configuration is incomplete (SESSION_SECRET required)." },
      { status: 500 },
    );
  }

  const response = NextResponse.json({
    success: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      tenantId: user.tenantId,
      tenantName: user.tenant.name,
      tenantSlug: user.tenant.slug,
      isDemo: user.tenant.isDemo,
    },
  });

  response.cookies.set(ADMIN_SESSION_COOKIE, token, buildSessionCookieOptions());
  return response;
}
