// A customer's or a car's visits in the three groups staff ask about.
import { mayGoHomeUnpaid, type ServiceJob } from "@autodeck/core";

export function visitRows(jobs: ServiceJob[]): { here: ServiceJob[]; unpaid: ServiceJob[]; past: ServiceJob[] } {
  const newest = [...jobs].sort((a, b) => Date.parse(b.scheduledAt) - Date.parse(a.scheduledAt));
  const over = (j: ServiceJob) => j.status === "DELIVERED" || j.status === "CANCELLED";
  return {
    here: newest.filter((j) => !over(j)),
    // Gone home but not paid: only the ones the office allowed to pay later, or an old bill nobody closed.
    unpaid: newest.filter((j) => j.status === "DELIVERED" && !j.visitId && j.totalAmount > 0 && (mayGoHomeUnpaid(j) ? j.paymentStatus !== "paid" : j.paymentStatus === "unpaid")),
    past: newest.filter(over),
  };
}
