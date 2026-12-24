// The line under "Bills and visits" on the You page: finished visits, bills and visits still to come.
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

const some = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : null);
/** "1 coming up, 4 visits done", or null when there is nothing yet: a zero is never shown. */
export function youLine(c: YouCounts): string | null {
  return [some(c.upcoming, "coming up", "coming up"), some(c.visits, "visit done", "visits done")].filter(Boolean).join(", ") || null;
}
