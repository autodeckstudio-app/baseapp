// Which bookings are waiting on the office, and why, in plain words.
// Matches what getOfficeQueue counts for Today's "Needs you".

import { needsNewTime, noShowNeedsDecision } from "@autodeck/core";

type NeedBooking = {
  status?: string;
  scheduledAt?: string;
  waitingSince?: string | null;
  cancelCategories?: string[];
  priceOnRequest?: boolean;
  quoteStatus?: string | null;
  missedAt?: string | null;
  noShowResolution?: string | null;
  paymentStatus?: string;
  advancePaidAt?: string | null;
  serviceRefundWaiting?: boolean;
  rescheduleRequest?: { status?: string; requestedDate?: string } | null;
};

const CLOSED = ["CANCELLED", "COMPLETED", "EXPIRED", "DELIVERED", "NO_SHOW"];

/** Asked for a price and has none yet. */
export const waitsForPrice = (b: NeedBooking): boolean => b.priceOnRequest === true && !CLOSED.includes(String(b.status)) && (!b.quoteStatus || b.quoteStatus === "requested");

/** The one thing this booking needs from the office, or null. */
export function bookingNeed(b: NeedBooking): string | null {
  if (noShowNeedsDecision(b)) return "Decide the refund";
  if (b.serviceRefundWaiting) return "Approve the refund";
  if (b.scheduledAt && needsNewTime({ ...b, status: String(b.status), scheduledAt: b.scheduledAt })) return "Needs a new time";
  if (b.rescheduleRequest?.status === "pending") return "Asked for a new time";
  if (waitsForPrice(b)) return "Set a price";
  return null;
}
