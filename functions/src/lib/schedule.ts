// Schedule and timezone utilities for the booking engine.
// All slot times are expressed in studio-local time (Asia/Kolkata by default).
import { eveningPlan, isBiggerService, rulesInForce, type OperatingHours, type StudioConfig } from "@autodeck/core";

// Returns the UTC offset in minutes for a given timezone at a specific UTC instant.
// Uses Intl.DateTimeFormat.formatToParts for DST-safe offset computation.
// For IST (Asia/Kolkata) there is no DST — the offset is always +330.
export function getTZOffsetMinutes(timezone: string, atUTC: Date): number {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(atUTC);
  const get = (type: string) =>
    parseInt(parts.find((p) => p.type === type)?.value ?? "0", 10);
  // Build a UTC instant that "looks like" the local time in UTC coordinates
  const localAsUTC = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return Math.round((localAsUTC - atUTC.getTime()) / 60000);
}

// Converts a local date+time ("YYYY-MM-DD", "HH:mm") to a UTC Date.
export function localToUTC(dateStr: string, timeStr: string, timezone: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number) as [number, number, number];
  const [hour, minute] = timeStr.split(":").map(Number) as [number, number];
  // Treat local time as UTC initially, then correct for the offset.
  const approxUTC = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const offset = getTZOffsetMinutes(timezone, approxUTC);
  return new Date(approxUTC.getTime() - offset * 60000);
}

// Converts a UTC Date to local "HH:mm" in the given timezone.
export function utcToLocalTime(utcDate: Date, timezone: string): string {
  return utcDate.toLocaleString("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

// Converts a UTC Date to a local "YYYY-MM-DD" date string.
export function utcToLocalDate(utcDate: Date, timezone: string): string {
  return utcDate.toLocaleDateString("en-CA", { timeZone: timezone });
}

// Parses "HH:mm" into minutes since midnight.
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return h * 60 + m;
}

// Converts minutes since midnight to "HH:mm".
export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// Returns "YYYY-MM-DD" for N days after the given local date string.
export function addDays(dateStr: string, days: number): string {
  // Use noon UTC to avoid date-boundary issues near midnight.
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Returns the UTC day-of-week (0=Sunday) for a local "YYYY-MM-DD" date string.
// Using noon UTC avoids timezone-crossing issues.
export function getDayOfWeek(localDateStr: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  const d = new Date(`${localDateStr}T12:00:00Z`);
  return d.getUTCDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

// Returns true if the given local date string is a holiday.
export function isHoliday(dateStr: string, holidays: string[]): boolean {
  return holidays.includes(dateStr);
}

// Walks forward from `startAt`, consuming `durationMinutes` of OPERATING-HOUR
// time only — closed days and holidays are skipped entirely, never counted.
// Mirrors AutoModz's documented multi-day model (doc04 §"Service catalogue":
// "A PPF job requiring 2,880 minutes = 4 working days + 480 minutes into
// day 5" — i.e. duration is consumed only during open hours, spread across
// as many working days as needed).
//
// For a service that fits within its start day's remaining operating
// window, this returns exactly startAt + durationMinutes — single-day
// services are computed identically to before this function existed.
//
// The returned instant is also the correct "bay becomes free" boundary for
// occupied-interval conflict checks: the bay is reserved continuously from
// startAt through this instant, including any closed/holiday gaps in
// between (the vehicle is physically present the whole time).
export function computeScheduleEnd(
  startAt: Date,
  durationMinutes: number,
  operatingHours: OperatingHours[],
  holidays: string[],
  timezone: string,
): Date {
  let remaining = durationMinutes;
  let currentDate = utcToLocalDate(startAt, timezone);
  let dayStartUTC = startAt;

  // Guard bound — generous multiple of MAX_SERVICE_SPAN_DAYS worth of
  // calendar days, so a studio with almost every day closed still resolves
  // rather than looping indefinitely.
  for (let guard = 0; guard < 400; guard++) {
    const skip = isHoliday(currentDate, holidays);
    const hours = operatingHours.find((h) => h.dayOfWeek === getDayOfWeek(currentDate));

    if (!skip && hours && !hours.closed) {
      const dayCloseUTC = localToUTC(currentDate, hours.close, timezone);
      const availableMinutesToday = Math.max(0, (dayCloseUTC.getTime() - dayStartUTC.getTime()) / 60000);

      if (remaining <= availableMinutesToday) {
        return new Date(dayStartUTC.getTime() + remaining * 60000);
      }
      remaining -= availableMinutesToday;
    }

    currentDate = addDays(currentDate, 1);
    const nextHours = operatingHours.find((h) => h.dayOfWeek === getDayOfWeek(currentDate));
    dayStartUTC = localToUTC(currentDate, nextHours?.open ?? "00:00", timezone);
  }

  // No open operating day was found in the guard window — the studio has no
  // usable weekly schedule configured (e.g. onboarding incomplete;
  // operatingHours is empty/all-closed). Its online-booking availability
  // engine is already non-functional in this state (computeAvailability
  // skips every day with no/closed hours, always returning zero slots), so
  // this is a pre-existing studio-configuration gap, not something this
  // function should turn into an unhandled crash for an in-person walk-in or
  // studio-initiated action. Fall back to naive continuous-time completion —
  // exactly the pre-multi-day behavior — rather than throwing.
  return new Date(startAt.getTime() + durationMinutes * 60000);
}

/**
 * When work that starts now is ready. A wash or a detail that would end soon after closing is finished the same night
 * (owner, 25 Dec 2026); bigger work, and anything longer, carries on when the studio opens again.
 */
export function readyFrom(startAt: Date, minutes: number, config: StudioConfig, categories: readonly (string | null | undefined)[]): Date {
  const end = computeScheduleEnd(startAt, minutes, config.operatingHours, config.holidays, config.timezone);
  const day = utcToLocalDate(startAt, config.timezone), hours = config.operatingHours.find((h) => h.dayOfWeek === getDayOfWeek(day));
  if (!hours || hours.closed || isHoliday(day, config.holidays) || !categories.length || categories.some((c) => !c || isBiggerService(c))) return end;
  const plan = eveningPlan({ startMs: startAt.getTime(), minutes, closesMs: localToUTC(day, hours.close, config.timezone).getTime(), big: false, rules: rulesInForce(config) });
  return plan === "finish_tonight" ? new Date(startAt.getTime() + minutes * 60000) : end;
}

/** Open studio minutes between two instants: closed hours, closed days and holidays do not count. */
export function openMinutesBetween(from: Date, to: Date, operatingHours: OperatingHours[], holidays: string[], timezone: string): number {
  let total = 0;
  const last = utcToLocalDate(to, timezone);
  for (let day = utcToLocalDate(from, timezone), guard = 0; day <= last && guard < 60; day = addDays(day, 1), guard++) {
    const hours = operatingHours.find((h) => h.dayOfWeek === getDayOfWeek(day));
    if (!hours || hours.closed || isHoliday(day, holidays)) continue;
    const start = Math.max(from.getTime(), localToUTC(day, hours.open, timezone).getTime());
    const end = Math.min(to.getTime(), localToUTC(day, hours.close, timezone).getTime());
    total += Math.max(0, Math.round((end - start) / 60000));
  }
  return total;
}
