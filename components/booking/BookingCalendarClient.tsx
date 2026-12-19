"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  MapPin,
  Phone,
} from "lucide-react";
import {
  MAX_BOOKING_ADVANCE_DAYS,
  addDaysToDateKey,
  buildCalendarIcs,
  formatFriendlyDate,
  getDayOfWeekForDateKey,
  type AvailabilitySlot,
  type BookingTimeSlot,
} from "@/lib/booking-calendar";

interface BookingCalendarClientProps {
  tenantSlug: string;
  tenantName: string;
  tenantPhone: string;
  serviceArea: string;
  timeZone: string;
  todayDateKey: string;
  allowSunday: boolean;
  isDemo: boolean;
  initialName?: string;
  initialEmail?: string;
  initialLeadId?: string;
}

interface ConfirmedBooking {
  bookingId: string;
  leadId: string;
  tenantName: string;
  tenantPhone: string;
  homeownerName: string;
  homeownerEmail: string;
  streetAddress: string;
  date: string;
  dateLabel: string;
  time: string;
  timeLabel: string;
  timeZone: string;
  scheduledAt: string;
  remindersScheduled: number;
  visitConfirmationSent: boolean;
  isDemo: boolean;
}

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getFirstBookableDateKey(todayDateKey: string, allowSunday: boolean): string {
  // Prefer tomorrow first so visitors immediately see a full set of open morning & afternoon slots
  for (let offset = 1; offset <= 14; offset++) {
    const candidate = addDaysToDateKey(todayDateKey, offset);
    const dow = getDayOfWeekForDateKey(candidate);
    if (allowSunday || dow !== 0) {
      return candidate;
    }
  }
  return addDaysToDateKey(todayDateKey, 1);
}

function buildMonthGrid(year: number, monthIndex0: number): Array<string | null> {
  const firstDayDow = new Date(Date.UTC(year, monthIndex0, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < firstDayDow; i++) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(
      `${year}-${String(monthIndex0 + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    );
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

function formatMonthTitle(year: number, monthIndex0: number): string {
  return new Date(Date.UTC(year, monthIndex0, 15)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function BookingCalendarClient({
  tenantSlug,
  tenantName,
  tenantPhone,
  serviceArea,
  timeZone,
  todayDateKey,
  allowSunday,
  isDemo,
  initialName,
  initialEmail,
  initialLeadId,
}: BookingCalendarClientProps) {
  const defaultDateKey = useMemo(
    () => getFirstBookableDateKey(todayDateKey, allowSunday),
    [todayDateKey, allowSunday],
  );
  const maxDateKey = useMemo(
    () => addDaysToDateKey(todayDateKey, MAX_BOOKING_ADVANCE_DAYS),
    [todayDateKey],
  );

  const [selectedDate, setSelectedDate] = useState<string>(defaultDateKey);
  const [viewYear, setViewYear] = useState<number>(() => Number(defaultDateKey.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState<number>(() => Number(defaultDateKey.slice(5, 7)) - 1);

  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState<boolean>(true);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<BookingTimeSlot | null>(null);

  // Form fields
  const [fullName, setFullName] = useState(initialName || "");
  const [email, setEmail] = useState(initialEmail || "");
  const [phone, setPhone] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [projectType, setProjectType] = useState<"kitchen" | "bathroom" | "full_home" | "other">(
    "kitchen",
  );
  const [notes, setNotes] = useState("");
  const [leadId, setLeadId] = useState(initialLeadId || "");
  const [website, setWebsite] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [confirmed, setConfirmed] = useState<ConfirmedBooking | null>(null);

  // Hydrate prefill from recent quote submission in sessionStorage if URL params were empty
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem("oakline_recent_lead");
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        leadId?: string;
        fullName?: string;
        email?: string;
        phone?: string;
      };
      if (!initialName && parsed.fullName) setFullName((prev) => prev || parsed.fullName || "");
      if (!initialEmail && parsed.email) setEmail((prev) => prev || parsed.email || "");
      if (parsed.phone) setPhone((prev) => prev || parsed.phone || "");
      if (!initialLeadId && parsed.leadId) setLeadId((prev) => prev || parsed.leadId || "");
    } catch {
      // Ignore storage access errors
    }
  }, [initialName, initialEmail, initialLeadId]);

  const fetchAvailability = useCallback(
    async (dateKey: string) => {
      setLoadingSlots(true);
      setSlotsError(null);
      try {
        const params = new URLSearchParams({
          date: dateKey,
          tenantSlug,
        });
        const resp = await fetch(`/api/public/booking/availability?${params.toString()}`, {
          cache: "no-store",
        });
        const payload = (await resp.json()) as {
          bookable?: boolean;
          reason?: string;
          slots?: AvailabilitySlot[];
          error?: string;
        };
        if (!resp.ok) {
          setSlots([]);
          setSelectedSlot(null);
          setSlotsError(payload.error || "Could not load open times for this day.");
          return;
        }

        const nextSlots = payload.slots ?? [];
        setSlots(nextSlots);
        if (!payload.bookable) {
          setSelectedSlot(null);
          setSlotsError(payload.reason || "No appointments available on this day.");
          return;
        }
        const firstOpen = nextSlots.find((s) => s.available);
        setSelectedSlot(firstOpen ? firstOpen.time : null);
      } catch {
        setSlots([]);
        setSelectedSlot(null);
        setSlotsError("Unable to reach the booking server. Please check your connection.");
      } finally {
        setLoadingSlots(false);
      }
    },
    [tenantSlug],
  );

  useEffect(() => {
    void fetchAvailability(selectedDate);
  }, [selectedDate, fetchAvailability]);

  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const todayYear = Number(todayDateKey.slice(0, 4));
  const todayMonth = Number(todayDateKey.slice(5, 7)) - 1;
  const maxYear = Number(maxDateKey.slice(0, 4));
  const maxMonth = Number(maxDateKey.slice(5, 7)) - 1;

  const canGoPrevMonth =
    viewYear > todayYear || (viewYear === todayYear && viewMonth > todayMonth);
  const canGoNextMonth = viewYear < maxYear || (viewYear === maxYear && viewMonth < maxMonth);

  const shiftMonth = (delta: -1 | 1) => {
    const dt = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(dt.getUTCFullYear());
    setViewMonth(dt.getUTCMonth());
  };

  const isCellBookable = (dateKey: string): boolean => {
    if (dateKey < todayDateKey || dateKey > maxDateKey) return false;
    const dow = getDayOfWeekForDateKey(dateKey);
    if (dow === 0 && !allowSunday) return false;
    return true;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setFieldErrors({});

    if (!selectedSlot) {
      setSubmitError("Please choose an available time slot on the calendar.");
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch("/api/public/booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantSlug,
          leadId: leadId || undefined,
          date: selectedDate,
          time: selectedSlot,
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          streetAddress: streetAddress.trim(),
          projectType,
          notes: notes.trim(),
          website,
        }),
      });
      const payload = (await resp.json()) as ConfirmedBooking & {
        error?: string;
        fieldErrors?: Record<string, string[]>;
      };

      if (!resp.ok) {
        setSubmitError(payload.error || "Could not confirm your visit. Please try again.");
        if (payload.fieldErrors) setFieldErrors(payload.fieldErrors);
        if (resp.status === 409) {
          void fetchAvailability(selectedDate);
        }
        return;
      }

      setConfirmed(payload);
    } catch {
      setSubmitError("Network error while confirming your booking. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadIcs = () => {
    if (!confirmed) return;
    const ics = buildCalendarIcs({
      bookingId: confirmed.bookingId,
      tenantName: confirmed.tenantName,
      tenantPhone: confirmed.tenantPhone,
      homeownerName: confirmed.homeownerName,
      streetAddress: confirmed.streetAddress,
      startUtc: new Date(confirmed.scheduledAt),
    });
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `oakline-design-visit-${confirmed.date}.ics`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (confirmed) {
    return (
      <div
        data-booking-confirmed
        className="mx-auto max-w-2xl rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-10"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-clay">
          In-Home Design Visit Confirmed
        </p>
        <h1 className="mt-2 font-serif text-3xl text-espresso sm:text-4xl">
          You&apos;re booked, {confirmed.homeownerName.split(" ")[0]}.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Our design specialist at <strong>{confirmed.tenantName}</strong> is scheduled to visit
          your home and bring finish samples. We&apos;ve also scheduled automatic 24-hour and 2-hour
          reminders.
        </p>

        <dl className="mt-6 grid gap-3 rounded-2xl border border-line bg-linen p-5 text-sm">
          <div className="flex items-start justify-between gap-4 border-b border-line pb-3">
            <dt className="flex items-center gap-2 text-ink-soft">
              <CalendarIcon className="h-4 w-4 text-clay" aria-hidden="true" />
              Date
            </dt>
            <dd className="text-right font-semibold text-espresso">{confirmed.dateLabel}</dd>
          </div>
          <div className="flex items-start justify-between gap-4 border-b border-line pb-3">
            <dt className="flex items-center gap-2 text-ink-soft">
              <Clock className="h-4 w-4 text-clay" aria-hidden="true" />
              Time
            </dt>
            <dd className="text-right font-semibold text-espresso">
              {confirmed.timeLabel} ({confirmed.timeZone})
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4 border-b border-line pb-3">
            <dt className="flex items-center gap-2 text-ink-soft">
              <MapPin className="h-4 w-4 text-clay" aria-hidden="true" />
              Visit Address
            </dt>
            <dd className="text-right font-semibold text-espresso">{confirmed.streetAddress}</dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="flex items-center gap-2 text-ink-soft">
              <Phone className="h-4 w-4 text-clay" aria-hidden="true" />
              Questions?
            </dt>
            <dd className="text-right font-medium text-espresso">{confirmed.tenantPhone}</dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadIcs}
            data-download-ics
            className="btn btn-primary"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Add to Calendar (.ics)
          </button>
          <Link href="/" className="btn btn-outline">
            Return to Home
          </Link>
        </div>

        {confirmed.isDemo && confirmed.leadId && (
          <div className="mt-6 border-t border-line pt-4">
            <Link
              href={`/admin/leads/${confirmed.leadId}`}
              className="text-xs font-semibold text-clay hover:underline"
            >
              Inspect Confirmed Visit &amp; 24h / 2h Reminders in Admin &rarr;
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Left Column: Interactive Monthly Calendar + Time Slots */}
      <section
        aria-label="Choose a date and time"
        className="rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-8 lg:col-span-6"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-clay">
              Step 1 · Select a Date
            </p>
            <h2 className="mt-1 font-serif text-2xl text-espresso sm:text-3xl">
              {formatMonthTitle(viewYear, viewMonth)}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              disabled={!canGoPrevMonth}
              aria-label="Previous month"
              className="btn btn-icon-dark"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              disabled={!canGoNextMonth}
              aria-label="Next month"
              className="btn btn-icon-dark"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-7 gap-1 text-center text-xs font-semibold uppercase tracking-wider text-ink-soft">
          {WEEKDAY_HEADERS.map((day) => (
            <div key={day} className="py-2">
              {day}
            </div>
          ))}
        </div>

        <div className="mt-1 grid grid-cols-7 gap-1.5" role="grid" aria-label="Booking calendar">
          {monthCells.map((dateKey, idx) => {
            if (!dateKey) {
              return <div key={`empty-${idx}`} className="h-11" aria-hidden="true" />;
            }
            const dayNum = Number(dateKey.slice(8, 10));
            const bookable = isCellBookable(dateKey);
            const isSelected = dateKey === selectedDate;
            const isToday = dateKey === todayDateKey;

            return (
              <button
                key={dateKey}
                type="button"
                data-calendar-date={dateKey}
                disabled={!bookable}
                aria-pressed={isSelected}
                aria-label={formatFriendlyDate(dateKey)}
                onClick={() => setSelectedDate(dateKey)}
                className={`relative flex h-11 w-full items-center justify-center rounded-xl text-sm font-medium transition ${
                  isSelected
                    ? "bg-espresso text-linen shadow-sm"
                    : bookable
                      ? "cursor-pointer bg-linen/60 text-espresso hover:bg-linen-2 hover:ring-1 hover:ring-espresso/40"
                      : "cursor-not-allowed text-ink-soft/35"
                } ${isToday && !isSelected ? "ring-1 ring-clay" : ""}`}
              >
                {dayNum}
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-xs text-ink-soft">
          Visits are 60 minutes with {tenantName}, Monday–Saturday ({serviceArea} · {timeZone}).
          Need a special time? Call {tenantPhone}.
        </p>

        {/* Time Slots */}
        <div className="mt-7 border-t border-line pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-clay">
              Step 2 · Pick a Time
            </p>
            <p className="text-sm font-medium text-espresso" data-selected-date-label>
              {formatFriendlyDate(selectedDate)}
            </p>
          </div>

          {loadingSlots ? (
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-12 animate-pulse rounded-xl border border-line bg-linen/70"
                />
              ))}
            </div>
          ) : slotsError ? (
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {slotsError}
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {slots.map((slot) => {
                const isPicked = selectedSlot === slot.time;
                return (
                  <button
                    key={slot.time}
                    type="button"
                    data-booking-slot={slot.time}
                    disabled={!slot.available}
                    aria-pressed={isPicked}
                    onClick={() => setSelectedSlot(slot.time)}
                    className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                      isPicked
                        ? "border-espresso bg-espresso text-linen"
                        : slot.available
                          ? "cursor-pointer border-line bg-white text-espresso hover:border-espresso"
                          : "cursor-not-allowed border-line/60 bg-linen/50 text-ink-soft/45 line-through"
                    }`}
                  >
                    <span>{slot.label}</span>
                    {!slot.available && (
                      <span className="text-[10px] font-normal no-underline">
                        {slot.reason === "Already booked" ? "Booked" : "Unavailable"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Right Column: Visit Details & Street Address Form */}
      <section
        aria-label="Your details for the in-home visit"
        className="rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-8 lg:col-span-6"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-clay">
          Step 3 · Confirm Your Visit
        </p>
        <h2 className="mt-1 font-serif text-2xl text-espresso sm:text-3xl">
          Where should we meet you?
        </h2>
        <p className="mt-2 text-sm text-ink-soft">
          Your free in-home design visit includes room measurements, cabinet finish samples, and an
          itemized written proposal.
        </p>

        <div className="mt-5 rounded-2xl border border-line bg-linen px-4 py-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-soft">Selected appointment</span>
            <span className="font-semibold text-espresso">
              {selectedSlot
                ? `${formatFriendlyDate(selectedDate)} · ${
                    slots.find((s) => s.time === selectedSlot)?.label ?? selectedSlot
                  }`
                : "Select an open time slot"}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="book-fullName" className="block text-sm font-medium text-espresso">
                Full Name <span className="text-clay">*</span>
              </label>
              <input
                id="book-fullName"
                name="fullName"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Jordan Bennett"
                className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-base text-espresso focus:border-espresso focus:outline-none sm:text-sm"
              />
              {fieldErrors.fullName?.[0] && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.fullName[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="book-phone" className="block text-sm font-medium text-espresso">
                Phone Number <span className="text-clay">*</span>
              </label>
              <input
                id="book-phone"
                name="phone"
                type="tel"
                required
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(512) 555-0194"
                className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-base text-espresso focus:border-espresso focus:outline-none sm:text-sm"
              />
              {fieldErrors.phone?.[0] && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.phone[0]}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="book-email" className="block text-sm font-medium text-espresso">
                Email Address <span className="text-clay">*</span>
              </label>
              <input
                id="book-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-base text-espresso focus:border-espresso focus:outline-none sm:text-sm"
              />
              {fieldErrors.email?.[0] && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.email[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="book-projectType" className="block text-sm font-medium text-espresso">
                Project Type
              </label>
              <select
                id="book-projectType"
                name="projectType"
                value={projectType}
                onChange={(e) =>
                  setProjectType(
                    e.target.value as "kitchen" | "bathroom" | "full_home" | "other",
                  )
                }
                className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-base text-espresso focus:border-espresso focus:outline-none sm:text-sm"
              >
                <option value="kitchen">Kitchen Remodeling</option>
                <option value="bathroom">Bathroom Remodeling</option>
                <option value="full_home">Full Home Remodeling</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="book-streetAddress" className="block text-sm font-medium text-espresso">
              Street address for the visit <span className="text-clay">*</span>
            </label>
            <input
              id="book-streetAddress"
              name="streetAddress"
              type="text"
              required
              autoComplete="street-address"
              value={streetAddress}
              onChange={(e) => setStreetAddress(e.target.value)}
              placeholder="1420 Barton Springs Rd, Austin, TX 78704"
              className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-base text-espresso focus:border-espresso focus:outline-none sm:text-sm"
            />
            <p className="mt-1 text-xs text-ink-soft">
              Used only so our designer knows where to arrive for your in-home visit.
            </p>
            {fieldErrors.streetAddress?.[0] && (
              <p className="mt-1 text-xs text-red-700">{fieldErrors.streetAddress[0]}</p>
            )}
          </div>

          <div>
            <label htmlFor="book-notes" className="block text-sm font-medium text-espresso">
              Notes for our designer <span className="text-xs text-ink-soft">(optional)</span>
            </label>
            <textarea
              id="book-notes"
              name="notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Gate code, parking tip, or finishes you'd like us to bring"
              className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-base text-espresso focus:border-espresso focus:outline-none sm:text-sm"
            />
          </div>

          {/* Honeypot */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="book-website">Website</label>
            <input
              id="book-website"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          {submitError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !selectedSlot}
            data-confirm-booking-btn
            className="btn btn-primary w-full justify-center py-3.5 text-base disabled:opacity-50"
          >
            {submitting ? "Confirming Your Design Visit..." : "Confirm Free Design Visit"}
          </button>

          <p className="text-center text-xs text-ink-soft">
            Free &amp; no-obligation · Instant confirmation + 24h &amp; 2h visit reminders.
            {isDemo ? " (Demo environment)" : ""}
          </p>
        </form>
      </section>
    </div>
  );
}
