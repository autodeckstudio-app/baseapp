import { onPriceCacheScopeChange, priceCache } from "./price-cache";
import { httpsCallable } from "firebase/functions";
import type { LiveStudioInfo } from "./studio-info";
import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  doc,
  getDoc,
  onSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { db, functions } from "./firebase";
import { COLLECTIONS } from "@autodeck/database";
import { isBookingMissed, bookingMissedAt, type Booking, type CarStay, type RemovalTerms, type VehicleCategory } from "@autodeck/core";

export function customerBookingState(booking: Booking): Booking {
  return isBookingMissed(booking) ? { ...booking, status: "CANCELLED", cancelledAt: new Date(bookingMissedAt(booking.scheduledAt)).toISOString(), cancellationReason: "Auto-cancelled: vehicle did not arrive by studio close." } : booking;
}

export interface AvailableSlot {
  date: string;
  startTime: string;
  endTime: string; // local time-of-day on estimatedEndDate (may differ from `date` for multi-day slots)
  estimatedEndDate: string; // "YYYY-MM-DD" - == date unless the service spans multiple days
  startAt: string;
  estimatedEndAt: string;
  /** Set when the car stays to dry: the days to tell the customer and the day it goes home. */
  stay?: CarStay | null;
}

type GetAvailabilityInput = {
  serviceId: string;
  studioId: string;
  startDate: string;
  lookAheadDays?: number;
  extraServiceIds?: string[];
};
type GetAvailabilityOutput = { slots: AvailableSlot[] };

type CreateBookingInput = {
  combinedReview?:{version:2|3;paymentChoice:'advance20'|'full';expectedTotalPaise:number;expectedPayNowPaise:number;transport?:{quoteId:string;kind:'pickup'|'drop'|'both';lat:number;lng:number;address:string;requestedPickupTime?:string}};
  serviceId: string;
  /** More services in the same visit (up to 4). The server prices them and checks they fit one slot. */
  extraServiceIds?: string[];
  vehicleId: string;
  vehicleCategory: string;
  studioId: string;
  scheduledDate: string;
  scheduledTime: string;
  idempotencyKey: string;
  notes?: string;
  /** The plan to take one included wash from. The server re-checks everything and prices the wash at zero. */
  membershipId?: string;
  /** A claimed gift code. The server checks and uses it; only sent while GIFT_LIVE is true. */
  giftCode?: string;
  /** online holds the slot 15 minutes until paid; studio confirms at once. */
  payMode?: "online" | "studio";
  advanceFlowVersion?: 1;
  /** The booking rules shown on this screen (hooks/useBookingRules.ts). */
  rulesVersion?: number;
};
type CreateBookingOutput = { booking: Booking };

type CancelBookingInput = { bookingId: string; reason: string };
type CancelBookingOutput = { success: boolean };

type RescheduleBookingInput = {
  bookingId: string;
  newDate: string;
  newTime: string;
  idempotencyKey: string;
};
type RescheduleBookingOutput = { booking: Booking };

export async function getAvailability(
  serviceId: string,
  studioId: string,
  startDate: string,
  lookAheadDays = 14,
  extraServiceIds: string[] = [],
  /** Moving this booking: its own length counts, and its own place never blocks it. */
  bookingId?: string,
): Promise<AvailableSlot[]> {
  const key = availabilityKey(serviceId, studioId, startDate, lookAheadDays, extraServiceIds);
  const ticket = bookingId ? null : beginAvailabilityRead(key);
  const fn = httpsCallable<GetAvailabilityInput, GetAvailabilityOutput>(
    functions,
    "getAvailability",
  );
  const result = await fn({ serviceId, studioId, startDate, lookAheadDays, ...(extraServiceIds.length ? { extraServiceIds } : {}), ...(bookingId ? { bookingId } : {}) });
  if (ticket && availabilityCache.get(key) === ticket) {
    ticket.slots = result.data.slots;
    ticket.at = Date.now();
  }
  return futureOnly(result.data.slots);
}

// Slots fetched in the last minute, so opening Book right after a service page shows times at once. Always refetched after.
type AvailabilityEntry = { at: number; slots: AvailableSlot[] | null };
const availabilityCache = new Map<string, AvailabilityEntry>();
onPriceCacheScopeChange(() => availabilityCache.clear());
const availabilityKey = (service: string, studio: string, date: string, days: number, extras: string[]) =>
  JSON.stringify([priceCache.scopeKey(), service, studio, date, days, extras]);

// Only the latest request for a selection can populate the preview. Clearing the
// map on sign-out also rejects an old response after signing back into the same account.
function beginAvailabilityRead(key: string): AvailabilityEntry {
  const ticket = { at: 0, slots: null };
  availabilityCache.delete(key);
  if (availabilityCache.size >= 24) {
    const oldest = availabilityCache.keys().next().value;
    if (oldest !== undefined) availabilityCache.delete(oldest);
  }
  availabilityCache.set(key, ticket);
  return ticket;
}
const futureOnly = (slots: AvailableSlot[]) => { const now = Date.now(); return slots.filter((s) => { const t = Date.parse(s.startAt); return Number.isNaN(t) || t > now; }); };
export function peekAvailability(serviceId: string, studioId: string, startDate: string, lookAheadDays = 14, extraServiceIds: string[] = []): AvailableSlot[] | null {
  const hit = availabilityCache.get(availabilityKey(serviceId, studioId, startDate, lookAheadDays, extraServiceIds));
  return hit?.slots && Date.now() - hit.at < 60_000 ? futureOnly(hit.slots) : null;
}

export async function createBooking(input: CreateBookingInput): Promise<Booking> {
  const fn = httpsCallable<CreateBookingInput, CreateBookingOutput>(
    functions,
    "createBooking",
  );
  const result = await fn(input);
  return result.data.booking;
}

export interface OrderInput { serviceId: string; extraServiceIds?: string[]; vehicleId: string; vehicleCategory: VehicleCategory; studioId: string; idempotencyKey: string; notes?: string; expectedTotalPaise: number; expectedPayNowPaise: number; rulesVersion: number; quote?: { id: string; revision: number; termsVersion: string } }
/** Work we order a product for: a booking without a time. Half is paid now, and the time is picked once the product is here. */
export async function orderProduct(input: OrderInput): Promise<Booking> {
  return (await httpsCallable<OrderInput, CreateBookingOutput>(functions, "orderProduct")(input)).data.booking;
}

export async function cancelBooking(
  bookingId: string,
  reason: string,
): Promise<CancelBookingOutput> {
  const fn = httpsCallable<CancelBookingInput & { customerContext: boolean }, CancelBookingOutput>(
    functions,
    "cancelBooking",
  );
  return (await fn({ bookingId, reason, customerContext: true })).data;
}

/** "Bring it the evening before": chosen or taken back by the customer. */
export async function earlyDrop(bookingId: string, step: "plan" | "undo"): Promise<void> {
  await httpsCallable(functions, "earlyDrop")({ bookingId, step, customerContext: true });
}

export type RemovalPreview = Pick<RemovalTerms, "serviceId" | "name" | "feePaise" | "refundPaise" | "totalPaise" | "duePaise">;

/** One service off, the rest goes ahead. Without `seen` the server only works out the money; with it, the service comes off when the money is still the same. */
export async function removeBookingService(bookingId: string, serviceId: string, seen?: RemovalPreview): Promise<RemovalPreview> {
  const fn = httpsCallable<object, RemovalPreview>(functions, "removeBookingService");
  return (await fn({ customerContext: true, bookingId, serviceId, ...(seen ? { expected: { feePaise: seen.feePaise, refundPaise: seen.refundPaise, totalPaise: seen.totalPaise } } : { preview: true }) })).data;
}

export async function rescheduleBooking(
  bookingId: string,
  newDate: string,
  newTime: string,
  idempotencyKey: string,
): Promise<Booking> {
  const fn = httpsCallable<RescheduleBookingInput & { customerContext: boolean }, RescheduleBookingOutput>(
    functions,
    "rescheduleBooking",
  );
  const result = await fn({ bookingId, newDate, newTime, idempotencyKey, customerContext: true });
  return result.data.booking;
}

export async function getMyBookings(uid: string, tenantId: string): Promise<Booking[]> {
  const q = query(
    collection(db, COLLECTIONS.customerBookings()),
    where("customerId", "==", uid),
    where("tenantId", "==", tenantId),
    orderBy("scheduledAt", "desc"),
  );
  const snap = await getDocs(q);
  // Without internet the SDK answers from memory, often with nothing. That is not "nothing booked".
  if (snap.metadata?.fromCache) throw new Error("bookings-offline");
  return snap.docs.map((d) => customerBookingState(d.data() as Booking));
}

export async function getBookingById(bookingId: string): Promise<Booking | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.customerBookings(), bookingId));
  if (!snap.exists()) return null;
  return customerBookingState(snap.data() as Booking);
}

// Generates a UUID-like idempotency key on the client.
export function generateIdempotencyKey(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

// Returns today's date string in "YYYY-MM-DD" format (IST-aware).
export function todayIST(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export async function approveBookingQuote(bookingId: string,expectedTotalPaise:number,expectedUpdatedAt:string): Promise<void> {
  const fn = httpsCallable<{ bookingId: string;expectedTotalPaise:number;expectedUpdatedAt:string }, { bookingId: string }>(functions, "respondToBookingQuote");
  await fn({ bookingId,expectedTotalPaise,expectedUpdatedAt });
}

export async function declineBookingQuote(bookingId: string, expectedTotalPaise: number, expectedUpdatedAt: string): Promise<void> {
  const fn = httpsCallable(functions, "respondToBookingQuote");
  await fn({ bookingId, expectedTotalPaise, expectedUpdatedAt, decision: "declined" });
}

export async function getStudioInfo(studioId: string): Promise<LiveStudioInfo> {
  const fn = httpsCallable<{ studioId: string }, LiveStudioInfo>(functions, "getStudioInfo");
  return (await fn({ studioId })).data;
}

export function listenToBooking(bookingId: string, onData: (booking: Booking | null) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(doc(db, COLLECTIONS.customerBookings(), bookingId), (snap) => onData(snap.exists() ? customerBookingState(snap.data() as Booking) : null), onError);
}
