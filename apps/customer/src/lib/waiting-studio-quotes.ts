// QA-11: studio quotes on the customer's own bookings that wait for their answer. Uses the bookings the
// customer can already read (getMyBookings); no new collection is opened to customers.
import type { Booking } from "@autodeck/core";

export function waitingStudioQuotes(bookings: readonly Booking[]): Booking[] {
  return bookings.filter((b) => b.priceOnRequest === true && b.quoteStatus === "quoted" && b.status !== "CANCELLED" && b.status !== "EXPIRED" && b.status !== "COMPLETED");
}
