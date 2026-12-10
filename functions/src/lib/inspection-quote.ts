import { HttpsError } from "firebase-functions/v2/https";

/**
 * Garage inspections opened since plan step 5 (11 Dec 2026) keep their quote on the quote record
 * (serviceQuoteJourneys), not on the inspection booking. The older booking-quote commands refuse them,
 * so one car never has two quotes. Bookings without the link (older garage jobs) are unchanged.
 */
export function assertNotOnQuoteRecord(b: { inspectionQuoteId?: string | null } | undefined | null): void {
  if (b && typeof b.inspectionQuoteId === "string" && b.inspectionQuoteId.length > 0) {
    throw new HttpsError("failed-precondition", "This car's quote is on its quote record. Open Garage quotes to write or send it.");
  }
}
