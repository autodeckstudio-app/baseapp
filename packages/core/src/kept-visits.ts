/**
 * Which visits stay booked when the car does not come (owner, 25 Dec 2026).
 *
 * A wash or a detail (stored as "washing") has a fixed hour, so an unpaid one ends at closing time that day.
 * Protection, garage and modifications bring a car in for bigger work, so the booking waits until the customer picks a
 * new time. So does anything already paid: the money stays with the booking, and only the admin can give it back.
 * A booking that waits holds no bay and asks for no payment.
 */
import { isBiggerVisit } from "./cancellation-policy.js";

export interface WaitingVisit {
  status: string;
  /** Set at closing time on the day the car did not come. A new time clears it. */
  waitingSince?: string | null;
  cancelCategories?: readonly string[];
  advancePaidAt?: string | null;
  paymentStatus?: string;
}

export const visitPaid = (b: Pick<WaitingVisit, "advancePaidAt" | "paymentStatus">): boolean =>
  Boolean(b.advancePaidAt) || b.paymentStatus === "paid" || b.paymentStatus === "partial";

/** True when this visit is kept for a new time instead of ending at closing time. */
export function keptForNewTime(b: WaitingVisit): boolean {
  return b.status === "CONFIRMED" && (Boolean(b.waitingSince) || visitPaid(b) || isBiggerVisit(b.cancelCategories ?? []));
}
