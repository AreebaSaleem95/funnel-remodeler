import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { resolveConsultationBookingUrl } from "@/lib/booking-url";
import { classifyDatabaseError, prisma } from "@/lib/db";
import { createQuoteLead } from "@/lib/leads";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import { resolveTenantBySlug } from "@/lib/tenant/resolver";
import { quoteRequestSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip = extractClientIp(request);
  const rate = checkRateLimit(`leads:post:${ip}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many quote requests. Please wait a few minutes before trying again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = quoteRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please correct the highlighted form fields.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const tenant = await resolveTenantBySlug(parsed.data.tenantSlug);
    if (!tenant) {
      return NextResponse.json(
        { error: "Remodeling contractor configuration not found." },
        { status: 404 },
      );
    }

    const result = await createQuoteLead({
      tenant,
      input: parsed.data,
    });

    return NextResponse.json(
      {
        success: true,
        leadId: result.lead.id,
        fullName: result.lead.fullName,
        projectType: result.lead.projectType,
        bookingUrl: resolveConsultationBookingUrl(tenant.bookingUrl),
        duplicate: result.duplicate,
        scheduledFollowUpsCount: result.scheduledFollowUps.length,
        customerEmailStatus: result.customerEmail?.success ? "sent" : result.duplicate ? "existing" : "logged_retry",
        ownerEmailStatus: result.ownerEmail?.success ? "sent" : result.duplicate ? "existing" : "logged_retry",
      },
      { status: result.duplicate ? 200 : 201 },
    );
  } catch (err) {
    const dbInfo = classifyDatabaseError(err);
    console.error(
      `[POST /api/leads] Failed to save lead (code=${dbInfo.code}, name=${dbInfo.name}, schemaMissing=${dbInfo.isSchemaMissing}).`,
    );
    if (dbInfo.isSchemaMissing) {
      return NextResponse.json(
        {
          error:
            "Our quote service is temporarily unavailable while database setup is being finalized. Please try again shortly.",
        },
        { status: 503 },
      );
    }
    if (dbInfo.isDatabaseUnavailable) {
      return NextResponse.json(
        {
          error:
            "Our quote service is temporarily unavailable while the database is offline. Please try again shortly.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Unable to process your quote request right now. Please try again." },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim();
  const bookingStatus = (searchParams.get("bookingStatus") || "").trim();
  const projectType = (searchParams.get("projectType") || "").trim();

  const where = {
    tenantId: session.tenantId,
    ...(bookingStatus && bookingStatus !== "all" ? { bookingStatus } : {}),
    ...(projectType && projectType !== "all" ? { projectType } : {}),
    ...(search
      ? {
          OR: [
            { fullName: { contains: search, mode: "insensitive" as const } },
            { email: { contains: search, mode: "insensitive" as const } },
            { phone: { contains: search, mode: "insensitive" as const } },
            { zipCode: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [leads, totalLeads, bookedLeads, unbookedLeads, pendingFollowUps, emailsSent] =
    await Promise.all([
      prisma.lead.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 100,
        include: {
          scheduledFollowUps: {
            orderBy: { sequenceDay: "asc" },
            select: { id: true, sequenceDay: true, status: true, scheduledAt: true, sentAt: true },
          },
          _count: {
            select: { emailLogs: true },
          },
        },
      }),
      prisma.lead.count({ where: { tenantId: session.tenantId } }),
      prisma.lead.count({ where: { tenantId: session.tenantId, bookingStatus: "booked" } }),
      prisma.lead.count({ where: { tenantId: session.tenantId, bookingStatus: { not: "booked" } } }),
      prisma.scheduledFollowUp.count({
        where: { tenantId: session.tenantId, status: "pending" },
      }),
      prisma.emailLog.count({
        where: {
          tenantId: session.tenantId,
          status: { in: ["sent", "simulated_sent"] },
        },
      }),
    ]);

  const recentThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const newLeads = await prisma.lead.count({
    where: {
      tenantId: session.tenantId,
      createdAt: { gte: recentThreshold },
    },
  });

  return NextResponse.json({
    metrics: {
      totalLeads,
      newLeads,
      bookedLeads,
      unbookedLeads,
      pendingFollowUps,
      emailsSent,
    },
    leads,
  });
}
