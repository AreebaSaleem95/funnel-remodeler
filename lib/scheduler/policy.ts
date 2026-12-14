/**
 * Follow-Up Scheduling Policy (Adapted from C:\Remodeler-FollowUp-System\app\services\scheduling_policy.py).
 *
 * - Default quote-funnel cadence: Day 1 (+24h), Day 3 (+72h), Day 7 (+168h) in UTC.
 * - Optional tenant-local quiet hours (8:00 AM - 8:00 PM) and Sunday exclusion preserved
 *   from the existing Eta Logics SchedulingPolicy when `enforceQuietHours` is enabled on the tenant.
 */

export const DEFAULT_FOLLOW_UP_DAYS = [1, 3, 7] as const;

export function parseFollowUpDays(rawJson?: string | null): number[] {
  if (!rawJson) return [...DEFAULT_FOLLOW_UP_DAYS];
  try {
    const parsed = JSON.parse(rawJson);
    if (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      parsed.every((d) => typeof d === "number" && Number.isInteger(d) && d > 0 && d <= 90)
    ) {
      return [...new Set(parsed)].sort((a, b) => a - b);
    }
  } catch {
    // fall back to default cadence
  }
  return [...DEFAULT_FOLLOW_UP_DAYS];
}

export function calculateFollowUpTimestampUtc(createdAt: Date, sequenceDay: number): Date {
  const hours = sequenceDay * 24;
  return new Date(createdAt.getTime() + hours * 60 * 60 * 1000);
}

export function buildFollowUpIdempotencyKey(
  tenantId: string,
  leadId: string,
  sequenceDay: number,
): string {
  return `followup:${tenantId}:${leadId}:day:${sequenceDay}`;
}

export function emailTypeForSequenceDay(
  sequenceDay: number,
): "follow_up_day_1" | "follow_up_day_3" | "follow_up_day_7" {
  if (sequenceDay === 1) return "follow_up_day_1";
  if (sequenceDay === 3) return "follow_up_day_3";
  return "follow_up_day_7";
}

function parseMinutes(hhmm: string, fallbackMinutes: number): number {
  const parts = hhmm.split(":");
  if (parts.length !== 2) return fallbackMinutes;
  const h = Number.parseInt(parts[0], 10);
  const m = Number.parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallbackMinutes;
  }
  return h * 60 + m;
}

function getLocalClock(date: Date, timeZone: string): { weekday: number; minutes: number } {
  const safeTz = timeZone || "America/New_York";
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }

  const parts = formatter.formatToParts(date);
  const weekdayStr = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hour = Number.parseInt(parts.find((p) => p.type === "hour")?.value ?? "10", 10) % 24;
  const minute = Number.parseInt(parts.find((p) => p.type === "minute")?.value ?? "0", 10);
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
    weekday: weekdayMap[weekdayStr] ?? 1,
    minutes: hour * 60 + minute,
  };
}

export function isWithinSendingWindow(params: {
  date: Date;
  timezone: string;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  allowSunday?: boolean;
}): boolean {
  const { weekday, minutes } = getLocalClock(params.date, params.timezone);
  if (weekday === 0 && !params.allowSunday) return false;
  const windowStart = parseMinutes(params.quietHoursEnd ?? "08:00", 8 * 60);
  const windowEnd = parseMinutes(params.quietHoursStart ?? "20:00", 20 * 60);
  return minutes >= windowStart && minutes < windowEnd;
}

export function nextPermittedSendTimeUtc(params: {
  date: Date;
  timezone: string;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  allowSunday?: boolean;
}): Date {
  let cursor = new Date(params.date.getTime());
  // Step forward in 30-minute increments (max 72h) to remain DST-safe across all US zones
  for (let i = 0; i < 144; i += 1) {
    if (isWithinSendingWindow({ ...params, date: cursor })) {
      return cursor;
    }
    cursor = new Date(cursor.getTime() + 30 * 60 * 1000);
  }
  return new Date(params.date.getTime() + 12 * 60 * 60 * 1000);
}
