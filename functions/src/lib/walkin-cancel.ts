// Rule for cancelling a walk-in that was started by mistake. Pure so it can be tested without Firestore.
// Only a walk-in (no booking) that has just been checked in, with nothing paid and no work started.
export const WALKIN_CANCELLABLE_STATUS = ["VEHICLE_RECEIVED"] as const;

export function walkinCancelBlock(job: { isWalkIn: boolean; bookingId?: string | null; status: string; paymentStatus: string }, quoteWalkin = false): string | null {
  if (!job.isWalkIn || (job.bookingId && !quoteWalkin)) return "Only a walk-in can be cancelled here. Bookings are cancelled from the admin app.";
  if (job.status === "CANCELLED") return null;
  // A car waiting for a quote (no bay, no work) can leave: the inspection is done or it was started by mistake (11 Dec 2026).
  const waitingQuoteCar = quoteWalkin && job.status === "STANDBY";
  if (!waitingQuoteCar && !(WALKIN_CANCELLABLE_STATUS as readonly string[]).includes(job.status)) return "Work has already started on this job, so it cannot be cancelled here.";
  if (job.paymentStatus !== "unpaid") return "A payment has been recorded on this job, so it cannot be cancelled here.";
  return null;
}
