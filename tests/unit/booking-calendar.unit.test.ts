import {
  buildCalendarIcs,
  checkDateBookable,
  computeDayAvailability,
  formatSlotLabel,
  zonedWallTimeToUtc,
} from "@/lib/booking-calendar";

describe("Interactive Booking Calendar Helpers", () => {
  test("formats 24h slots to readable 12h US labels", () => {
    expect(formatSlotLabel("09:00")).toBe("9:00 AM");
    expect(formatSlotLabel("12:00")).toBe("12:00 PM");
    expect(formatSlotLabel("13:30")).toBe("1:30 PM");
    expect(formatSlotLabel("16:30")).toBe("4:30 PM");
  });

  test("rejects past dates and Sundays by default, allows weekdays within 60 days", () => {
    // Fixed reference: Saturday, Dec 19, 2026 at 14:00 UTC (8:00 AM CST)
    const now = new Date("2026-12-19T14:00:00.000Z");

    // Past date
    expect(
      checkDateBookable({ dateKey: "2026-12-18", timeZone: "America/Chicago", now }).bookable,
    ).toBe(false);

    // Sunday Dec 20, 2026
    expect(
      checkDateBookable({ dateKey: "2026-12-20", timeZone: "America/Chicago", now }).bookable,
    ).toBe(false);

    // Monday Dec 21, 2026
    expect(
      checkDateBookable({ dateKey: "2026-12-21", timeZone: "America/Chicago", now }).bookable,
    ).toBe(true);
  });

  test("marks already-booked slots unavailable and prevents double-booking", () => {
    const now = new Date("2026-12-19T14:00:00.000Z");
    const bookedAt1030 = zonedWallTimeToUtc("2026-12-21", "10:30", "America/Chicago");

    const day = computeDayAvailability({
      dateKey: "2026-12-21",
      timeZone: "America/Chicago",
      existingVisitTimestamps: [bookedAt1030],
      now,
    });

    expect(day.bookable).toBe(true);
    expect(day.slots).toHaveLength(6);
    expect(day.slots.find((s) => s.time === "09:00")?.available).toBe(true);
    expect(day.slots.find((s) => s.time === "10:30")?.available).toBe(false);
    expect(day.slots.find((s) => s.time === "10:30")?.reason).toBe("Already booked");
    expect(day.slots.find((s) => s.time === "12:00")?.available).toBe(true);
  });

  test("generates valid RFC 5545 .ics calendar invite with visit street address", () => {
    const ics = buildCalendarIcs({
      bookingId: "bk_test_123",
      tenantName: "Oakline Kitchen & Bath",
      tenantPhone: "(512) 555-0194",
      homeownerName: "Taylor Anderson",
      streetAddress: "1420 Barton Springs Rd, Austin, TX 78704",
      startUtc: new Date("2026-12-21T16:30:00.000Z"),
    });

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("SUMMARY:Free In-Home Design Visit — Oakline Kitchen & Bath");
    expect(ics).toContain("LOCATION:1420 Barton Springs Rd\\, Austin\\, TX 78704");
    expect(ics).toContain("DTSTART:20261221T163000Z");
    expect(ics).toContain("DTEND:20261221T173000Z");
    expect(ics).toContain("END:VCALENDAR");
  });
});
