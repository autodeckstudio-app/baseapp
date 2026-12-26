/**
 * What happens around the booked time when the car is not here yet (owner, 25 Dec 2026).
 *
 * 1. Once the booked time has passed and the car has not come, nobody is asked to pay online.
 * 2. Until closing time that day the customer, the team or the office can move the visit to a later free time
 *    the same day. That does not use up the customer's one change.
 * 3. Not here by closing time: an unpaid wash or detail is cancelled by itself. Everything else stays booked, without a
 *    time, until the customer picks a new one (kept-visits.ts, functions/src/lib/missed-bookings.ts).
 * 4. The first time, the new time is free. A second miss, or no new time within the days of the rules (60), ends the booking:
 *    the late charge applies and the rest goes back once the admin approves it (owner, 26 Dec 2026).
 */
import { bookingMissedAt } from "./constants.js";
import { orderHasNoTime, type BookingOrder } from "./product-order.js";

interface Booked { status: string; scheduledAt: string; standbyArrivedAt?: string | null; waitingSince?: string | null; droppedOffAt?: string | null; order?: BookingOrder }

const NOT_HERE_JOB = new Set<string | null | undefined>([undefined, null, "PENDING_VEHICLE"]);
const IST_MS = 330 * 60_000;
const istDate = (ms: number) => new Date(ms + IST_MS).toISOString().slice(0, 10);

function notHere(b: Booked, jobStatus?: string | null): boolean {
  return (b.status === "CONFIRMED" || b.status === "PENDING") && !b.standbyArrivedAt && !b.droppedOffAt && NOT_HERE_JOB.has(jobStatus);
}

/** The booked time has passed and the car has not come. No online payment may be started or shown. */
export function bookedTimePassed(b: Booked, jobStatus?: string | null, now: number = Date.now()): boolean {
  // An order has no time yet, so none has passed.
  if (orderHasNoTime(b)) return false;
  const start = Date.parse(b.scheduledAt);
  return notHere(b, jobStatus) && Number.isFinite(start) && now >= start;
}

/** The day this visit can still be moved within, or null: only on the booked day itself, before closing, while the car is not here. */
export function sameDayMoveDate(b: Booked, jobStatus?: string | null, now: number = Date.now()): string | null {
  if (orderHasNoTime(b)) return null;
  const start = Date.parse(b.scheduledAt);
  if (b.status !== "CONFIRMED" || !notHere(b, jobStatus) || !Number.isFinite(start) || !(now < bookingMissedAt(b.scheduledAt))) return null;
  const today = istDate(now);
  return istDate(start) === today ? today : null;
}

/** A paid visit that ended because the car did not come waits for the admin to approve the refund. */
export function noShowNeedsDecision(b: { status?: unknown; missedAt?: unknown; noShowResolution?: unknown; paymentStatus?: unknown; advancePaidAt?: unknown }): boolean {
  if (b.status !== "CANCELLED" || !b.missedAt || b.noShowResolution) return false;
  return !!b.advancePaidAt || b.paymentStatus === "paid" || b.paymentStatus === "partial";
}
