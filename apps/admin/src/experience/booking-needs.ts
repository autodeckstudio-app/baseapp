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
  noShowRule?: string;
  paymentStatus?: string;
  advancePaidAt?: string | null;
  rescheduleRequest?: { status?: string; requestedDate?: string } | null;
};

const CLOSED = ["CANCELLED", "COMPLETED", "EXPIRED", "DELIVERED", "NO_SHOW"];

/** The one thing this booking needs from the office, or null. */
export function bookingNeed(b: NeedBooking): string | null {
  if (noShowNeedsDecision(b)) return "Did not come. Decide the refund";
  if (b.scheduledAt && needsNewTime({ ...b, status: String(b.status), scheduledAt: b.scheduledAt })) return "Did not come. Needs a new time";
  if (b.rescheduleRequest?.status === "pending") return "Asked for a new time";
  if (b.priceOnRequest === true && !CLOSED.includes(String(b.status)) && (!b.quoteStatus || b.quoteStatus === "requested")) return "Waiting for a price";
  return null;
}
