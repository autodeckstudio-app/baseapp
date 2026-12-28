// A customer's or a car's visits in the groups staff ask about.
import { mayGoHomeUnpaid, type ServiceJob } from "@autodeck/core";

export function visitRows(jobs: ServiceJob[]): { here: ServiceJob[]; coming: ServiceJob[]; unpaid: ServiceJob[]; past: ServiceJob[] } {
  const newest = [...jobs].sort((a, b) => Date.parse(b.scheduledAt) - Date.parse(a.scheduledAt));
  const over = (j: ServiceJob) => j.status === "DELIVERED" || j.status === "CANCELLED";
  const notHere = (j: ServiceJob) => j.status === "PENDING_VEHICLE" && !j.droppedOffAt;
  return {
    here: newest.filter((j) => !over(j) && !notHere(j)),
    // Booked, waiting for a new time, or waiting for a product we ordered.
    coming: newest.filter(notHere).reverse(),
    // Gone home but not paid: only the ones the office allowed to pay later, or an old bill nobody closed.
    unpaid: newest.filter((j) => j.status === "DELIVERED" && !j.visitId && j.totalAmount > 0 && (mayGoHomeUnpaid(j) ? j.paymentStatus !== "paid" : j.paymentStatus === "unpaid")),
    past: newest.filter(over),
  };
}
