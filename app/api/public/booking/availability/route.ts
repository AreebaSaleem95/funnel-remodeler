import { NextResponse } from "next/server";
import {
  computeDayAvailability,
  getZonedDateParts,
  isValidDateKey,
  normalizeTimezone,
  zonedWallTimeToUtc,
} from "@/lib/booking-calendar";
import { classifyDatabaseError, prisma } from "@/lib/db";
import { resolveTenantBySlug } from "@/lib/tenant/resolver";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const tenantSlug = (searchParams.get("tenantSlug") || "").trim() || undefined;
  const requestedDate = (searchParams.get("date") || "").trim();

  let tenant;
  try {
    tenant = await resolveTenantBySlug(tenantSlug);
  } catch (err) {
    const info = classifyDatabaseError(err);
    console.error(`[GET /api/public/booking/availability] Tenant lookup failed (${info.code}).`);
    return NextResponse.json(
      { error: "Booking calendar is temporarily unavailable. Please try again shortly." },
      { status: 503 },
    );
  }

  if (!tenant) {
    return NextResponse.json({ error: "Service provider not found." }, { status: 404 });
  }

  const timeZone = normalizeTimezone(tenant.timezone);
  const now = new Date();
  const dateKey = requestedDate || getZonedDateParts(now, timeZone).dateKey;

  if (!isValidDateKey(dateKey)) {
    return NextResponse.json(
      { error: "Please provide a valid date in YYYY-MM-DD format." },
      { status: 400 },
    );
  }

  // Query bookings spanning the full target local calendar day (+/- 1 hour cushion)
  const dayStartUtc = zonedWallTimeToUtc(dateKey, "00:00", timeZone);
  const dayEndUtc = new Date(dayStartUtc.getTime() + 25 * 60 * 60 * 1000);

  let existingBookings: Array<{ visitScheduledAt: Date | null }> = [];
  try {
    existingBookings = await prisma.booking.findMany({
      where: {
        tenantId: tenant.id,
        status: "booked",
        visitScheduledAt: {
          gte: dayStartUtc,
          lte: dayEndUtc,
        },
      },
      select: { visitScheduledAt: true },
    });
  } catch (err) {
    const info = classifyDatabaseError(err);
    console.error(`[GET /api/public/booking/availability] Booking query failed (${info.code}).`);
    return NextResponse.json(
      { error: "Could not load available times right now. Please try again shortly." },
      { status: 503 },
    );
  }

  const existingVisitTimestamps = existingBookings
    .map((b) => b.visitScheduledAt)
    .filter((dt): dt is Date => dt instanceof Date);

  const availability = computeDayAvailability({
    dateKey,
    timeZone,
    existingVisitTimestamps,
    now,
    allowSunday: tenant.allowSundaySending,
  });

  return NextResponse.json({
    ...availability,
    tenantName: tenant.name,
  });
}
