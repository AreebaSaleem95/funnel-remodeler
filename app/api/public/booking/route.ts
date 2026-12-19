import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { updateLeadBookingStatus } from "@/lib/booking";
import {
  BOOKING_TIME_SLOTS,
  computeDayAvailability,
  formatFriendlyDate,
  formatSlotLabel,
  isValidDateKey,
  normalizeTimezone,
  zonedWallTimeToUtc,
} from "@/lib/booking-calendar";
import { classifyDatabaseError, prisma } from "@/lib/db";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import { resolveTenantBySlug } from "@/lib/tenant/resolver";
import { isValidUsPhone, normalizeUsPhone, PROJECT_TYPES } from "@/lib/validation";

const publicBookingSchema = z.object({
  tenantSlug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  leadId: z
    .string()
    .trim()
    .max(80)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
  date: z.string().trim().refine(isValidDateKey, "Please select a valid date."),
  time: z.enum(BOOKING_TIME_SLOTS, {
    errorMap: () => ({ message: "Please select an available time slot." }),
  }),
  fullName: z
    .string()
    .trim()
    .min(2, "Please enter your full name.")
    .max(120, "Name is too long."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address.")
    .max(200),
  phone: z
    .string()
    .trim()
    .refine(isValidUsPhone, "Please enter a valid 10-digit US phone number."),
  streetAddress: z
    .string()
    .trim()
    .min(5, "Please enter the street address for your free in-home design visit.")
    .max(240, "Street address is too long."),
  projectType: z.enum(PROJECT_TYPES).optional().default("kitchen"),
  notes: z.string().trim().max(1000).optional().default(""),
  website: z.string().optional(), // Honeypot field
});

export async function POST(request: Request) {
  const clientIp = extractClientIp(request);
  const rateLimit = checkRateLimit(`public-booking:${clientIp}`, 10, 15 * 60 * 1000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many booking requests. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = publicBookingSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please check the required booking fields and try again.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = parsed.data;

  // Honeypot silent reject
  if (data.website && data.website.trim().length > 0) {
    return NextResponse.json({ success: true }, { status: 201 });
  }

  let tenant;
  try {
    tenant = await resolveTenantBySlug(data.tenantSlug);
  } catch (err) {
    const info = classifyDatabaseError(err);
    console.error(`[POST /api/public/booking] Tenant lookup failed (${info.code}).`);
    return NextResponse.json(
      { error: "Booking service is temporarily unavailable. Please try again shortly." },
      { status: 503 },
    );
  }

  if (!tenant) {
    return NextResponse.json({ error: "Service provider not found." }, { status: 404 });
  }

  const timeZone = normalizeTimezone(tenant.timezone);
  const now = new Date();
  const visitScheduledAt = zonedWallTimeToUtc(data.date, data.time, timeZone);

  // Verify the chosen date & slot are still open in PostgreSQL (no double-booking)
  const dayStartUtc = zonedWallTimeToUtc(data.date, "00:00", timeZone);
  const dayEndUtc = new Date(dayStartUtc.getTime() + 25 * 60 * 60 * 1000);

  let existingBookings: Array<{ visitScheduledAt: Date | null }> = [];
  try {
    existingBookings = await prisma.booking.findMany({
      where: {
        tenantId: tenant.id,
        status: "booked",
        visitScheduledAt: { gte: dayStartUtc, lte: dayEndUtc },
      },
      select: { visitScheduledAt: true },
    });
  } catch (err) {
    const info = classifyDatabaseError(err);
    console.error(`[POST /api/public/booking] Availability query failed (${info.code}).`);
    return NextResponse.json(
      { error: "Unable to verify slot availability right now. Please try again." },
      { status: 503 },
    );
  }

  const availability = computeDayAvailability({
    dateKey: data.date,
    timeZone,
    existingVisitTimestamps: existingBookings
      .map((b) => b.visitScheduledAt)
      .filter((dt): dt is Date => dt instanceof Date),
    now,
    allowSunday: tenant.allowSundaySending,
  });

  const targetSlot = availability.slots.find((s) => s.time === data.time);
  if (!availability.bookable || !targetSlot || !targetSlot.available) {
    return NextResponse.json(
      {
        error:
          targetSlot?.reason === "Already booked"
            ? "That time slot was just reserved. Please pick another available time."
            : availability.reason || "That time slot is no longer available. Please choose another time.",
      },
      { status: 409 },
    );
  }

  const normalizedPhone = normalizeUsPhone(data.phone) ?? data.phone;
  const bookingNotes = [
    `Street address for visit: ${data.streetAddress}`,
    data.notes ? `Homeowner notes: ${data.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    // 1. Find matching existing lead (by explicit leadId or latest matching email within this tenant)
    let lead = data.leadId
      ? await prisma.lead.findFirst({
          where: { id: data.leadId, tenantId: tenant.id },
        })
      : null;

    if (!lead) {
      lead = await prisma.lead.findFirst({
        where: { tenantId: tenant.id, email: data.email.toLowerCase() },
        orderBy: { createdAt: "desc" },
      });
    }

    // 2. If visitor booked directly from the landing page without a prior quote submission, create a real Lead
    if (!lead) {
      const zipMatch = data.streetAddress.match(/\b(\d{5})\b/);
      lead = await prisma.lead.create({
        data: {
          tenantId: tenant.id,
          fullName: data.fullName,
          email: data.email.toLowerCase(),
          phone: normalizedPhone,
          zipCode: zipMatch ? zipMatch[1] : "78701",
          projectType: data.projectType,
          propertyType: "house",
          budget: "Not sure yet",
          projectTimeline: "immediately",
          projectDescription: `Direct calendar booking for free in-home design visit.\n${bookingNotes}`,
          bookingStatus: "not_booked",
          followUpStatus: "suppressed",
          emailConsent: true,
          whatsappOptIn: false,
          unsubscribeToken: crypto.randomBytes(24).toString("hex"),
          utmSource: "direct_booking_calendar",
          isDemo: tenant.isDemo,
        },
      });
    }

    // 3. Persist real Booking, cancel pending follow-ups, send visit confirmation email, and schedule 24h & 2h reminders
    const externalBookingId = `oakcal_${tenant.slug}_${data.date}_${data.time.replace(":", "")}_${lead.id}`;
    const bookingResult = await updateLeadBookingStatus({
      tenantId: tenant.id,
      leadId: lead.id,
      bookingStatus: "booked",
      provider: "oakline_calendar",
      externalBookingId,
      visitScheduledAt,
      notes: bookingNotes,
      now,
    });

    if (!bookingResult || !bookingResult.booking) {
      return NextResponse.json(
        { error: "Could not complete your booking. Please try again." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        bookingId: bookingResult.booking.id,
        leadId: lead.id,
        tenantName: tenant.name,
        tenantPhone: tenant.phone || "(512) 555-0194",
        homeownerName: data.fullName,
        homeownerEmail: data.email,
        streetAddress: data.streetAddress,
        date: data.date,
        dateLabel: formatFriendlyDate(data.date),
        time: data.time,
        timeLabel: formatSlotLabel(data.time),
        timeZone,
        scheduledAt: visitScheduledAt.toISOString(),
        remindersScheduled: bookingResult.visitReminders.filter((r) => r.status === "pending").length,
        visitConfirmationSent: Boolean(bookingResult.visitConfirmationEmail?.success),
        isDemo: tenant.isDemo,
      },
      { status: 201 },
    );
  } catch (err) {
    const info = classifyDatabaseError(err);
    console.error(`[POST /api/public/booking] Booking persistence failed (${info.code}).`);
    return NextResponse.json(
      { error: "We could not save your booking right now. Please try again shortly." },
      { status: 503 },
    );
  }
}
