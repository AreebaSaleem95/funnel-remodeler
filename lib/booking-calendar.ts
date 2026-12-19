export const BOOKING_TIME_SLOTS = [
  "09:00",
  "10:30",
  "12:00",
  "13:30",
  "15:00",
  "16:30",
] as const;

export type BookingTimeSlot = (typeof BOOKING_TIME_SLOTS)[number];

export const BOOKING_DURATION_MINUTES = 60;
export const MAX_BOOKING_ADVANCE_DAYS = 60;
export const MIN_LEAD_TIME_MINUTES = 120;

export interface AvailabilitySlot {
  time: BookingTimeSlot;
  label: string;
  isoUtc: string;
  available: boolean;
  reason?: string;
}

export function formatSlotLabel(slot: string): string {
  const [hStr, mStr] = slot.split(":");
  const hour24 = Number.parseInt(hStr || "9", 10);
  const minute = Number.parseInt(mStr || "0", 10);
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}

export function isValidDateKey(dateKey: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const [y, m, d] = dateKey.split("-").map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  );
}

/**
 * Returns local calendar date parts ("YYYY-MM-DD" and dayOfWeek 0=Sun..6=Sat)
 * in the requested IANA timezone.
 */
export function getZonedDateParts(
  date: Date,
  timeZone: string,
): { year: number; month: number; day: number; dateKey: string; dayOfWeek: number } {
  const safeTz = normalizeTimezone(timeZone);
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });
  const parts = fmt.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const year = Number.parseInt(map.year || "2026", 10);
  const month = Number.parseInt(map.month || "1", 10);
  const day = Number.parseInt(map.day || "1", 10);
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    year,
    month,
    day,
    dateKey: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    dayOfWeek: weekdayMap[map.weekday || "Mon"] ?? 1,
  };
}

export function normalizeTimezone(timeZone?: string | null): string {
  const candidate = (timeZone || "").trim() || "America/Chicago";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return "America/Chicago";
  }
}

/**
 * Converts a wall-clock dateKey ("YYYY-MM-DD") and time ("HH:MM") in an IANA timezone
 * into an exact UTC Date (handles DST transitions accurately).
 */
export function zonedWallTimeToUtc(
  dateKey: string,
  time: string,
  timeZone: string,
): Date {
  const safeTz = normalizeTimezone(timeZone);
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);

  // Initial UTC guess matching the wall clock numbers
  const utcGuessMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  const getOffsetMs = (ms: number): number => {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    const parts = fmt.formatToParts(new Date(ms));
    const m: Record<string, number> = {};
    for (const p of parts) {
      if (p.type !== "literal") m[p.type] = Number.parseInt(p.value, 10);
    }
    const asUtc = Date.UTC(
      m.year,
      (m.month || 1) - 1,
      m.day || 1,
      (m.hour || 0) % 24,
      m.minute || 0,
      m.second || 0,
      0,
    );
    return asUtc - ms;
  };

  // Two-pass refinement handles DST boundary jumps accurately
  const offset1 = getOffsetMs(utcGuessMs);
  const pass1 = utcGuessMs - offset1;
  const offset2 = getOffsetMs(pass1);
  return new Date(utcGuessMs - offset2);
}

export function getDayOfWeekForDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function checkDateBookable(params: {
  dateKey: string;
  timeZone: string;
  now?: Date;
  allowSunday?: boolean;
}): { bookable: boolean; reason?: string } {
  const { dateKey, timeZone, allowSunday = false } = params;
  const now = params.now ?? new Date();

  if (!isValidDateKey(dateKey)) {
    return { bookable: false, reason: "Invalid date format." };
  }

  const today = getZonedDateParts(now, timeZone).dateKey;
  if (dateKey < today) {
    return { bookable: false, reason: "Past dates cannot be booked." };
  }

  const maxDate = addDaysToDateKey(today, MAX_BOOKING_ADVANCE_DAYS);
  if (dateKey > maxDate) {
    return {
      bookable: false,
      reason: `Please pick a date within the next ${MAX_BOOKING_ADVANCE_DAYS} days.`,
    };
  }

  const dow = getDayOfWeekForDateKey(dateKey);
  if (dow === 0 && !allowSunday) {
    return {
      bookable: false,
      reason: "Design visits are scheduled Monday through Saturday.",
    };
  }

  return { bookable: true };
}

export function computeDayAvailability(params: {
  dateKey: string;
  timeZone: string;
  existingVisitTimestamps: Date[];
  now?: Date;
  allowSunday?: boolean;
}): {
  dateKey: string;
  timeZone: string;
  bookable: boolean;
  reason?: string;
  slots: AvailabilitySlot[];
} {
  const safeTz = normalizeTimezone(params.timeZone);
  const now = params.now ?? new Date();
  const check = checkDateBookable({
    dateKey: params.dateKey,
    timeZone: safeTz,
    now,
    allowSunday: params.allowSunday,
  });

  if (!check.bookable) {
    return {
      dateKey: params.dateKey,
      timeZone: safeTz,
      bookable: false,
      reason: check.reason,
      slots: [],
    };
  }

  const minAllowedMs = now.getTime() + MIN_LEAD_TIME_MINUTES * 60 * 1000;
  const conflictWindowMs = BOOKING_DURATION_MINUTES * 60 * 1000;

  const slots: AvailabilitySlot[] = BOOKING_TIME_SLOTS.map((slot) => {
    const slotUtc = zonedWallTimeToUtc(params.dateKey, slot, safeTz);
    const slotMs = slotUtc.getTime();

    if (slotMs < minAllowedMs) {
      return {
        time: slot,
        label: formatSlotLabel(slot),
        isoUtc: slotUtc.toISOString(),
        available: false,
        reason: "Too soon to book",
      };
    }

    const overlapsExisting = params.existingVisitTimestamps.some(
      (existing) => Math.abs(existing.getTime() - slotMs) < conflictWindowMs,
    );

    if (overlapsExisting) {
      return {
        time: slot,
        label: formatSlotLabel(slot),
        isoUtc: slotUtc.toISOString(),
        available: false,
        reason: "Already booked",
      };
    }

    return {
      time: slot,
      label: formatSlotLabel(slot),
      isoUtc: slotUtc.toISOString(),
      available: true,
    };
  });

  return {
    dateKey: params.dateKey,
    timeZone: safeTz,
    bookable: true,
    slots,
  };
}

export function formatFriendlyDate(dateKey: string): string {
  if (!isValidDateKey(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function buildCalendarIcs(params: {
  bookingId: string;
  tenantName: string;
  tenantPhone?: string | null;
  homeownerName: string;
  streetAddress: string;
  startUtc: Date;
  durationMinutes?: number;
}): string {
  const duration = params.durationMinutes ?? BOOKING_DURATION_MINUTES;
  const endUtc = new Date(params.startUtc.getTime() + duration * 60 * 1000);
  const summary = `Free In-Home Design Visit — ${params.tenantName}`;
  const description = [
    `Homeowner: ${params.homeownerName}`,
    `Visit Address: ${params.streetAddress}`,
    params.tenantPhone ? `Contractor Phone: ${params.tenantPhone}` : "",
    `Reference: ${params.bookingId}`,
  ]
    .filter(Boolean)
    .join("\n");

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Oakline Kitchen & Bath//Booking Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(params.bookingId)}@oakline-funnel`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(params.startUtc)}`,
    `DTEND:${formatIcsUtc(endUtc)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(params.streetAddress)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
