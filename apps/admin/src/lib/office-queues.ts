"use client";
// Office queues fed by the customer and studio apps: booked visits and garage prices waiting for the office.
import { collection, doc, getDoc, onSnapshot, query, where, type Unsubscribe } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { quoteDraftSubtotal, vehicleSnapshotLabel, type Booking, type QuoteDraft, type VisitRequestRead, type VisitWindow, type VisitWindowIssue } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { db, functions } from "./firebase";
import { formatPlate } from "./format";

export async function getExpectedVisits(studioId: string, day?: string) {
  return (await httpsCallable<unknown, { day: string; requests: VisitRequestRead[] }>(functions, "getExpectedVisits")({ studioId, ...(day ? { day } : {}) })).data;
}
export async function markVisitNoShow(row: VisitRequestRead) {
  return (await httpsCallable<unknown, VisitRequestRead>(functions, "updateVisitRequest")({ id: row.id, expectedVersion: row.version, operationId: crypto.randomUUID(), action: "no_show" })).data;
}
export type OfficeVisitPlan = { operationId: string; studioId: string; customerId: string; vehicleId: string; serviceIds: string[]; day: string; window: VisitWindow; problem?: string };
/** Books a visit for a customer who called. The server checks the window, the car and the one-visit-a-car rule. */
export async function planVisitForCustomer(input: OfficeVisitPlan) {
  return (await httpsCallable<OfficeVisitPlan, VisitRequestRead>(functions, "requestVisitForCustomer")(input)).data;
}
export async function getVisitWindows(studioId: string) {
  return (await httpsCallable<unknown, { today: string; days: { day: string; windows: { window: VisitWindow; issue: VisitWindowIssue | null }[] }[] }>(functions, "getVisitWindows")({ studioId })).data.days;
}
/** The customer called to cancel. The window is free again. */
export async function cancelVisitForCustomer(row: VisitRequestRead) {
  return (await httpsCallable<unknown, VisitRequestRead>(functions, "updateVisitRequest")({ id: row.id, expectedVersion: row.version, operationId: crypto.randomUUID(), action: "withdraw" })).data;
}

/** A short-lived link to the photo a customer sent with a planned visit. */
export async function getVisitPhotoUrl(visitId: string): Promise<string> {
  return (await httpsCallable<unknown, { url: string }>(functions, "getPrivateFileUrl")({ kind: "visitPhoto", id: visitId })).data.url;
}

export type GaragePriceRow = { draft: QuoteDraft; car: string; subtotalPaise: number };
/** Staff prices waiting for the office, oldest first. Equality filters only, so no composite index. */
export function listenToGaragePrices(tenantId: string, onData: (rows: GaragePriceRow[]) => void, onError: () => void): Unsubscribe {
  const q = query(collection(db, COLLECTIONS.quoteDrafts()), where("tenantId", "==", tenantId), where("state", "==", "with_office"));
  return onSnapshot(q, (s) => {
    const drafts = s.docs.map((d) => d.data() as QuoteDraft).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
    void Promise.all(drafts.map(async (draft) => {
      const b = (await getDoc(doc(db, COLLECTIONS.bookings(), draft.bookingId)).catch(() => null))?.data() as Booking | undefined;
      const v = b?.vehicleSnapshot;
      return { draft, car: v ? ([vehicleSnapshotLabel(v), v.registrationNumber ? formatPlate(v.registrationNumber) : null].filter(Boolean).join(" · ") || "Car") : "Car", subtotalPaise: quoteDraftSubtotal(draft.lines) };
    })).then(onData, onError);
  }, onError);
}

export type ReviewRow = { id: string; customerId?: string; bookingId: string | null; jobId: string | null; rating: number; comment: string; createdAt: string; officeReply?: { text: string; at: string } | null };
/** Customer ratings, newest first. Equality filter only. */
export function listenToReviews(tenantId: string, onData: (rows: ReviewRow[]) => void, onError: () => void): Unsubscribe {
  return onSnapshot(query(collection(db, COLLECTIONS.reviews()), where("tenantId", "==", tenantId)), (s) => onData(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewRow, "id">) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt))), onError);
}
/** Sent again, it replaces the first reply. */
export async function replyToReview(reviewId: string, text: string): Promise<void> { await httpsCallable(functions, "replyToReview")({ reviewId, text }); }
