// The counts strip on the You page: finished visits, bills and visits still to come.
import type { Booking } from "@autodeck/core";

export type YouCounts = { visits: number; bills: number; upcoming: number };

export function youCounts(bookings: Pick<Booking, "status" | "invoiceId">[]): YouCounts {
  let visits = 0, bills = 0, upcoming = 0;
  for (const b of bookings) {
    if (b.status === "COMPLETED") visits++;
    if (b.invoiceId) bills++;
    if (b.status === "PENDING" || b.status === "CONFIRMED" || b.status === "ACTIVE") upcoming++;
  }
  return { visits, bills, upcoming };
}
