// The line under "Bills and past visits" on the You page: finished visits and their bills. Visits to come are on Bookings.
import type { Booking } from "@autodeck/core";

export type YouCounts = { visits: number; bills: number };

export function youCounts(bookings: Pick<Booking, "status" | "invoiceId">[]): YouCounts {
  let visits = 0, bills = 0;
  for (const b of bookings) {
    if (b.status === "COMPLETED") visits++;
    if (b.invoiceId) bills++;
  }
  return { visits, bills };
}

const some = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : null);
/** "4 visits done, 3 bills", or null when there is nothing yet: a zero is never shown. */
export function youLine(c: YouCounts): string | null {
  return [some(c.visits, "visit done", "visits done"), some(c.bills, "bill", "bills")].filter(Boolean).join(", ") || null;
}
