"use client";

import { collection, query, where, orderBy, limit, doc, getDoc, getDocs, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { db } from "./firebase";
import { COLLECTIONS } from "@autodeck/database";
import type { Booking, ServiceJob, Payment, Invoice, ApprovalRequest, Customer, Vehicle, Service, QuoteDraft, RemovalTerms } from "@autodeck/core";

const LIST_LIMIT = 300;
export const BOOKINGS_LIST_LIMIT = LIST_LIMIT;

/** Live, tenant-wide booking feed - newest scheduled slot first. Filters beyond
 * tenantId (status/service/studio/customer/vehicle search) are applied client-side
 * to avoid a combinatorial explosion of composite indexes for a bounded admin list. */
export function listenToBookings(
  tenantId: string,
  onData: (bookings: Booking[]) => void,
  onError: (err: Error) => void,
  max: number = LIST_LIMIT,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.bookings()),
    where("tenantId", "==", tenantId),
    orderBy("scheduledAt", "desc"),
    limit(max),
  );
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as Booking)), onError);
}

/** Cars still booked on one studio day, asked before that day is closed. */
export async function carsBookedOn(tenantId: string, day: string): Promise<number> {
  const from = Date.parse(`${day}T00:00:00+05:30`);
  const snap = await getDocs(query(
    collection(db, COLLECTIONS.bookings()),
    where("tenantId", "==", tenantId),
    where("scheduledAt", ">=", new Date(from).toISOString()),
    where("scheduledAt", "<", new Date(from + 86_400_000).toISOString()),
    orderBy("scheduledAt", "desc"),
  ));
  return snap.docs.filter((d) => ["PENDING", "CONFIRMED"].includes((d.data() as Booking).status)).length;
}

export function listenToBooking(
  bookingId: string,
  onData: (booking: Booking | null) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, COLLECTIONS.bookings(), bookingId),
    (snap) => onData(snap.exists() ? (snap.data() as Booking) : null),
    onError,
  );
}

export function listenToJobForBooking(
  bookingId: string,
  tenantId: string,
  onData: (job: ServiceJob | null) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.jobs()),
    where("bookingId", "==", bookingId),
    where("tenantId", "==", tenantId),
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.empty ? null : (snap.docs.at(0)?.data() as ServiceJob | undefined) ?? null),
    onError,
  );
}

export function listenToApprovalsForJob(
  jobId: string,
  tenantId: string,
  onData: (approvals: ApprovalRequest[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.approvals()),
    where("jobId", "==", jobId),
    where("tenantId", "==", tenantId),
    orderBy("createdAt", "desc"),
  );
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as ApprovalRequest)), onError);
}

export function listenToPaymentForJob(
  jobId: string,
  tenantId: string,
  onData: (payment: Payment | null) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.payments()),
    where("jobId", "==", jobId),
    where("tenantId", "==", tenantId),
    orderBy("createdAt", "desc"),
    limit(1),
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.empty ? null : (snap.docs.at(0)?.data() as Payment | undefined) ?? null),
    onError,
  );
}

export function listenToInvoiceForJob(
  jobId: string,
  tenantId: string,
  onData: (invoice: Invoice | null) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, COLLECTIONS.invoices()), where("jobId", "==", jobId), where("tenantId", "==", tenantId));
  return onSnapshot(
    q,
    (snap) => onData(snap.empty ? null : (snap.docs.at(0)?.data() as Invoice | undefined) ?? null),
    onError,
  );
}

export async function getCustomer(customerId: string): Promise<Customer | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.customers(), customerId));
  return snap.exists() ? (snap.data() as Customer) : null;
}

export async function getVehicle(vehicleId: string): Promise<Vehicle | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.vehicles(), vehicleId));
  return snap.exists() ? (snap.data() as Vehicle) : null;
}

export async function getService(serviceId: string): Promise<Service | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.services(), serviceId));
  return snap.exists() ? (snap.data() as Service) : null;
}

export async function setBookingQuote(bookingId: string, basePricePaise: number): Promise<void> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  await httpsCallable<{ bookingId: string; basePricePaise: number }, { bookingId: string }>(functions, "setBookingQuote")({ bookingId, basePricePaise });
}

/** Live staff garage quotation for a price-on-request booking (doc id == bookingId); null when none. */
export function listenToQuoteDraft(bookingId: string, onData: (draft: QuoteDraft | null) => void, onError: (err: Error) => void): Unsubscribe {
  return onSnapshot(doc(db, COLLECTIONS.quoteDrafts(), bookingId), (s) => onData(s.exists() ? (s.data() as QuoteDraft) : null), onError);
}

/** Office records a customer's yes or no to the price (customer not on the app). Server checks and logs it. */
export async function officeAnswerQuote(input: { bookingId: string; expectedTotalPaise: number; expectedUpdatedAt: string; decision: "approved" | "declined"; channel: "phone" | "whatsapp" | "in_person"; note: string }): Promise<void> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  await httpsCallable(functions, "officeAnswerQuote")(input);
}

/** Office approves (sends to the customer) or returns the staff quotation. The server prices it. */
export async function decideQuoteDraft(input: { bookingId: string; revision: number; decision: "send" | "return"; note?: string }): Promise<void> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  await httpsCallable(functions, "decideQuoteDraft")(input);
}

export interface CancelSummary { paidPaise: number; policyFeePaise: number; feePaise: number; feeStatus: string; refundPaise: number; method: string | null; manualRefund?: boolean }

export async function adminCancelBooking(input: { bookingId: string; reason: string; feeAction: "charge" | "waive"; preview?: boolean }): Promise<CancelSummary> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  const res = await httpsCallable<typeof input, CancelSummary>(functions, "adminCancelBooking")(input);
  return res.data;
}

export type RemovalSummary = Pick<RemovalTerms, "serviceId" | "name" | "pricePaise" | "feePaise" | "refundPaise" | "totalPaise" | "duePaise"> & { refundWaiting?: boolean };

/** Takes one service off a booking that goes on. `preview` only works out the money. */
export async function removeBookingService(input: { bookingId: string; serviceId: string; feeAction: "charge" | "waive"; preview?: true; expected?: { feePaise: number; refundPaise: number; totalPaise: number } }): Promise<RemovalSummary> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  return (await httpsCallable<typeof input, RemovalSummary>(functions, "removeBookingService")(input)).data;
}

export async function approveServiceRefund(bookingId: string, removalId: string): Promise<void> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  await httpsCallable(functions, "approveServiceRefund")({ bookingId, removalId });
}

/** Admin-only: the office physically returned the money (cash/UPI by hand)
 * and records that fact. The callable clears the booking's refund-owed
 * obligation and marks the payment refunded - no provider money moves. */
export async function settleManualRefund(paymentId: string, note: string): Promise<void> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  const fn = httpsCallable<{ paymentId: string; note: string }, unknown>(functions, "settleManualRefund");
  await fn({ paymentId, note });
}

export async function settleCancellationFee(bookingId: string, action: "collected" | "waived", note?: string): Promise<void> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  await httpsCallable(functions, "settleCancellationFee")({ bookingId, action, ...(note?.trim() ? { note: note.trim() } : {}) });
}

export interface NoShowCandidate { key: string; chargePaise: number; refundPaise: number }
export interface NoShowPreview { bookingId: string; capturedPaise: number; candidates: NoShowCandidate[]; policyNote: string }

export async function recordNoShowContact(bookingId: string, channel: "phone" | "whatsapp" | "in_person", note: string): Promise<void> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  await httpsCallable(functions, "recordNoShowContact")({ bookingId, channel, note });
}

export async function previewNoShowResolution(bookingId: string): Promise<NoShowPreview> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  const res = await httpsCallable<{ bookingId: string }, NoShowPreview>(functions, "previewNoShowResolution")({ bookingId });
  return res.data;
}

export interface NoShowResolutionState {
  resolution: string | null;
  chargePaise: number;
  refundRequestId: string | null;
  refundAmountPaise: number | null;
  refundStatus: string | null;
}

export async function getNoShowResolution(bookingId: string): Promise<NoShowResolutionState> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  const res = await httpsCallable<{ bookingId: string }, NoShowResolutionState & { bookingId: string }>(functions, "getNoShowResolution")({ bookingId });
  return res.data;
}

export async function resolveNoShow(input: { bookingId: string; resolution: "charge" | "waive" | "reopen"; chargePaise?: number; reason: string }): Promise<{ refundRequestId: string | null }> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  const res = await httpsCallable<typeof input, { refundRequestId: string | null }>(functions, "resolveNoShow")(input);
  return res.data;
}

export async function decideBookingRescheduleRequest(
  bookingId: string,
  approve: boolean,
  idempotencyKey: string,
  note?: string,
): Promise<void> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  const payload: { bookingId: string; approve: boolean; idempotencyKey: string; note?: string } = { bookingId, approve, idempotencyKey };
  if (note !== undefined) payload.note = note;
  await httpsCallable<typeof payload, unknown>(
    functions,
    "decideBookingRescheduleRequest",
  )(payload);
}

/** The evening before: planned or undone for the customer, or the car is here now and waits for its day. */
export async function earlyDrop(bookingId: string, step: "plan" | "undo" | "here"): Promise<void> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  await httpsCallable(functions, "earlyDrop")({ bookingId, step });
}

/** A free look at finished work. The customer is told and picks the time; the Office can pick it too. */
export async function giveFreeCheck(input: { jobId: string; serviceId: string; minutes: number }): Promise<{ bookingId: string }> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  return (await httpsCallable<typeof input, { bookingId: string }>(functions, "giveFreeCheck")(input)).data;
}

/** "We can't do these": each customer is asked for a new time. `left` are the ones that could not be changed, and why. */
export async function askNewTime(studioId: string, bookingIds: string[]): Promise<{ asked: string[]; left: { bookingId: string; why: string }[] }> {
  const { httpsCallable } = await import("firebase/functions");
  const { functions } = await import("./firebase");
  return (await httpsCallable<{ studioId: string; bookingIds: string[] }, { asked: string[]; left: { bookingId: string; why: string }[] }>(functions, "askNewTime")({ studioId, bookingIds })).data;
}
