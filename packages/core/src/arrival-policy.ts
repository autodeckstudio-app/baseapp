/**
 * What happens around the booked time when the car is not here yet (owner, 25 Dec 2026).
 *
 * 1. Once the booked time has passed and the car has not come, nobody is asked to pay online.
 * 2. Until closing time that day the customer, the team or the office can move the visit to a later free time
 *    the same day. That does not use up the customer's one change.
 * 3. Not here by closing time: an unpaid wash or detail is cancelled by itself. Everything else stays booked, without a
 *    time, until the customer picks a new one (kept-visits.ts, functions/src/lib/missed-bookings.ts).
 * 4. Nothing is refunded by itself. What was paid stays with the booking, and only the admin can give it back. Bookings
 *    paid under the earlier promise (20% kept, the rest refunded on a cancel) keep that promise: see noShowRule.
 */
import { bookingMissedAt } from "./constants.js";

export type NoShowRule = "all";

interface Booked { status: string; scheduledAt: string; standbyArrivedAt?: string | null }

const NOT_HERE_JOB = new Set<string | null | undefined>([undefined, null, "PENDING_VEHICLE"]);
const IST_MS = 330 * 60_000;
const istDate = (ms: number) => new Date(ms + IST_MS).toISOString().slice(0, 10);

function notHere(b: Booked, jobStatus?: string | null): boolean {
  return (b.status === "CONFIRMED" || b.status === "PENDING") && !b.standbyArrivedAt && NOT_HERE_JOB.has(jobStatus);
}

/** The booked time has passed and the car has not come. No online payment may be started or shown. */
export function bookedTimePassed(b: Booked, jobStatus?: string | null, now: number = Date.now()): boolean {
  const start = Date.parse(b.scheduledAt);
  return notHere(b, jobStatus) && Number.isFinite(start) && now >= start;
}

/** The day this visit can still be moved within, or null: only on the booked day itself, before closing, while the car is not here. */
export function sameDayMoveDate(b: Booked, jobStatus?: string | null, now: number = Date.now()): string | null {
  const start = Date.parse(b.scheduledAt);
  if (b.status !== "CONFIRMED" || !notHere(b, jobStatus) || !Number.isFinite(start) || !(now < bookingMissedAt(b.scheduledAt))) return null;
  const today = istDate(now);
  return istDate(start) === today ? today : null;
}

/** A visit that never came still needs the admin's word only when money was paid under the earlier promise. */
export function noShowNeedsDecision(b: { status?: unknown; missedAt?: unknown; noShowResolution?: unknown; noShowRule?: unknown; paymentStatus?: unknown; advancePaidAt?: unknown }): boolean {
  if (b.status !== "CANCELLED" || !b.missedAt || b.noShowResolution || b.noShowRule === "all") return false;
  return !!b.advancePaidAt || b.paymentStatus === "paid" || b.paymentStatus === "partial";
}
