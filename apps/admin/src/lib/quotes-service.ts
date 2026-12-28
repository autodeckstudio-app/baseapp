"use client";

// Every price the office sends: prices customers asked for, and garage prices they still have to answer.
import { collection, onSnapshot, query, where, type Unsubscribe } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import type { Booking, QuoteCommand, QuoteJourney, QuotePhase } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { waitsForPrice } from "../experience/booking-needs";
import { db, functions } from "./firebase";

export type ServiceQuote = Pick<QuoteJourney, "requestedReference" | "id" | "bookingId" | "customerId" | "studioId" | "scope" | "phase" | "offer" | "version" | "findings" | "draft" | "history" | "officeAnswer"> & {
  customer?: { name: string | null } | null; vehicle?: { make: string | null; model: string | null; registrationNumber: string | null } | null; service?: { name: string | null } | null;
};
export type QuoteCursor = { createdAt: string; id: string } | null;
type Page = { quotes: ServiceQuote[]; limited: boolean; nextCursor: QuoteCursor };

export async function getQuotes(studioId: string, phase: QuotePhase, cursor: QuoteCursor = null): Promise<Page> {
  return (await httpsCallable<unknown, Page>(functions, "getServiceQuotes")({ studioId, phase, ...(cursor ? { cursor } : {}) })).data;
}
export async function getQuoteHistory(studioId: string, key: { vehicleId: string } | { customerId: string }): Promise<ServiceQuote[]> {
  return (await httpsCallable<unknown, Page>(functions, "getServiceQuotes")({ studioId, ...key })).data.quotes;
}
/** The server checks the version, so two people cannot answer the same quote. */
export async function sendQuoteCommand(q: ServiceQuote, command: QuoteCommand): Promise<ServiceQuote> {
  const r = await httpsCallable<unknown, ServiceQuote>(functions, "updateServiceQuote")({ id: q.id, expectedVersion: q.version, operationId: crypto.randomUUID(), command });
  return { ...q, ...r.data };
}

/** Bookings that wait for a first price. A car here for a free check is in the list by its quote. Equality filters only, so no composite index. */
export function listenToAskedPrices(tenantId: string, onData: (rows: Booking[]) => void, onError: () => void): Unsubscribe {
  return onSnapshot(query(collection(db, COLLECTIONS.bookings()), where("tenantId", "==", tenantId), where("priceOnRequest", "==", true)), (s) =>
    onData(s.docs.map((d) => d.data() as Booking).filter((b) => waitsForPrice(b) && !b.inspectionQuoteId).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))), onError);
}

/** Garage prices sent to customers who have not said yes or no. Equality filters only, so no composite index. */
export function listenToSentPrices(tenantId: string, onData: (rows: Booking[]) => void, onError: () => void): Unsubscribe {
  return onSnapshot(query(collection(db, COLLECTIONS.bookings()), where("tenantId", "==", tenantId), where("quoteStatus", "==", "quoted")), (s) =>
    onData(s.docs.map((d) => d.data() as Booking).filter((b) => b.status !== "CANCELLED" && b.status !== "EXPIRED" && b.status !== "COMPLETED").sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))), onError);
}
