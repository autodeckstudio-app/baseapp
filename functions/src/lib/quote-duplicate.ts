import type { Firestore, Query, QuerySnapshot } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";

/**
 * Duplicate quote guard. One open quote request per customer, car and item.
 * "Open" means a request still waiting for a price, a price waiting for the customer,
 * or an approved quote whose booking is still live. Declined, expired, cancelled,
 * completed and booked-out requests do not block a fresh request.
 */
const CLOSED_BOOKING = new Set(["COMPLETED", "CANCELLED", "EXPIRED"]);
const OPEN_QUOTE = new Set(["requested", "quoted", "approved"]);
const CLOSED_JOURNEY = new Set(["declined", "visit_booked"]);

type BookingLike = { id?: string; priceOnRequest?: boolean; quoteStatus?: unknown; status?: unknown; quoteExpiresAt?: unknown; vehicleId?: unknown; serviceId?: unknown };

export function isOpenQuoteBooking(b: BookingLike, nowMs: number): boolean {
  if (b.priceOnRequest !== true) return false;
  if (!OPEN_QUOTE.has(String(b.quoteStatus))) return false;
  if (CLOSED_BOOKING.has(String(b.status))) return false;
  if (b.quoteStatus === "quoted" && typeof b.quoteExpiresAt === "string" && Date.parse(b.quoteExpiresAt) < nowMs) return false;
  return true;
}

export function isOpenQuoteJourney(q: { phase?: unknown }): boolean {
  return !CLOSED_JOURNEY.has(String(q.phase));
}

/** Customer-facing wording for the status of the request that already exists. */
export function quoteStatusWords(quoteStatus: string): string {
  if (quoteStatus === "requested") return "waiting for the studio to send a price";
  if (quoteStatus === "quoted") return "the price is ready for you to review";
  if (quoteStatus === "approved") return "you approved the price";
  return quoteStatus;
}

export type OpenQuoteBooking = { id: string; quoteStatus: string };

/** Looks for an open quote booking for the same customer, car and service. Read-only, works inside a transaction via `get`. */
export async function findOpenQuoteBooking(
  get: (q: Query) => Promise<QuerySnapshot>,
  db: Firestore,
  key: { tenantId: string; customerId: string; vehicleId: string; serviceId: string },
  nowMs: number,
): Promise<OpenQuoteBooking | null> {
  const snap = await get(
    db.collection(COLLECTIONS.bookings())
      .where("tenantId", "==", key.tenantId)
      .where("customerId", "==", key.customerId)
      .where("vehicleId", "==", key.vehicleId)
      .where("serviceId", "==", key.serviceId)
      .limit(50),
  );
  for (const d of snap.docs) {
    const b = d.data() as BookingLike;
    if (isOpenQuoteBooking(b, nowMs)) return { id: d.id, quoteStatus: String(b.quoteStatus) };
  }
  return null;
}
