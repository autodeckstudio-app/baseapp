/**
 * When scenario A's visit happens, for the browser seed (qa-seed-e2e.ts).
 *
 * A wash needs a slot that ends before the studio closes at 23:59, so from 22:00 IST
 * there is no slot left today and createBooking rightly refuses a time in the past.
 * The browser check still needs the car on Studio Today at every hour the suite can
 * run, and Studio Today lists only visits dated today. So a late run seeds the visit
 * as a car already in the bay: booked for an hour ago, still in progress. The slot it
 * is booked through (tomorrow morning) only exists so the real createBooking call
 * runs; the seed then moves the visit, its job and its bay reservations together.
 *
 * Pure and clock-injected, so the 22:00 rule is unit-tested without the emulators.
 */

const IST_OFFSET_MS = 5.5 * 3600_000;

/** First IST hour with no wash slot left today (the day closes at 23:59). */
export const NO_SLOT_LEFT_HOUR_IST = 22;

export type ScenarioAPlan =
  | { inBay: false; bookDate: string; bookTime: string }
  | { inBay: true; bookDate: string; bookTime: string; startAt: string };

/** IST wall-clock parts of an instant. */
export function istParts(at: Date): { date: string; hour: number; minute: number } {
  const shifted = new Date(at.getTime() + IST_OFFSET_MS);
  return { date: shifted.toISOString().slice(0, 10), hour: shifted.getUTCHours(), minute: shifted.getUTCMinutes() };
}

/** An instant as the IST date ("YYYY-MM-DD") and time ("HH:mm") a booking stores. */
export function istSlot(at: Date): { date: string; time: string } {
  const { date, hour, minute } = istParts(at);
  return { date, time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` };
}

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * `inBay: false` books later today, the ordinary case.
 * `inBay: true` books tomorrow morning and reports the instant the visit really started
 * (an hour before the seed ran), for the seed to move the visit to.
 */
export function scenarioAPlan(now: Date, options: { inBay?: boolean } = {}): ScenarioAPlan {
  const { date, hour } = istParts(now);
  if (options.inBay || hour >= NO_SLOT_LEFT_HOUR_IST) {
    return {
      inBay: true,
      bookDate: addDays(date, 1),
      bookTime: "10:00",
      startAt: new Date(now.getTime() - 3_600_000).toISOString(),
    };
  }
  return { inBay: false, bookDate: date, bookTime: `${String(Math.min(hour + 1, 23)).padStart(2, "0")}:00` };
}
