// The last bookings and papers this phone loaded, kept so they can still be read without internet.
// Only what the list shows is kept: no amounts, document numbers or photos. Signing out removes it.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { bookingCode, type Booking } from "@autodeck/core";
import type { MyPaper } from "./paper-service";
import { paperName } from "./documents";
import { orderWords } from "./order-words";

export interface SavedBooking { id: string; code: string; service: string; car: string; date: string; time: string; status: Booking["status"]; /** An order without a time yet: where it is, and the day we expect it. */ order?: { title: string; sub: string } }
export interface SavedPaper { id: string; name: string; expiresOn: string | null }
export interface SavedCopy { owner: string; bookings: SavedBooking[]; bookingsAt: number | null; papers: Record<string, { car: string; rows: SavedPaper[]; at: number }> }

/** One phone can be used by more than one customer over time, so every copy carries whose it is. */
export const savedCopyOwner = (tenantId: string, uid: string, customerId: string): string => `${tenantId}:${uid}:${customerId}`;

const KEY = "autodeck.saved-copy";
const MAX_BOOKINGS = 20;
let queue: Promise<unknown> = Promise.resolve();

export async function readSavedCopy(): Promise<SavedCopy | null> {
  try {
    const x = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null") as SavedCopy | null;
    return x && typeof x.owner === "string" && Array.isArray(x.bookings) && x.papers && typeof x.papers === "object" ? x : null;
  } catch { return null; }
}

/** One write at a time, so bookings and papers saved together never lose each other. A different customer starts fresh. */
function change(owner: string, edit: (copy: SavedCopy) => void): Promise<void> {
  const next = queue.then(async () => {
    const saved = await readSavedCopy();
    const copy: SavedCopy = saved?.owner === owner ? saved : { owner, bookings: [], bookingsAt: null, papers: {} };
    edit(copy);
    await AsyncStorage.setItem(KEY, JSON.stringify(copy));
  }).catch(() => undefined);
  queue = next;
  return next;
}

export function saveBookingsCopy(owner: string, rows: readonly Booking[], nameOf: (b: Booking) => string, carOf: (b: Booking) => string, now = Date.now()): Promise<void> {
  return change(owner, (copy) => {
    copy.bookings = rows.slice(0, MAX_BOOKINGS).map((b) => { const order = orderWords(b); return { id: b.id, code: bookingCode(b.id), service: nameOf(b), car: carOf(b), date: b.scheduledDate, time: b.scheduledTime, status: b.status, ...(order ? { order: { title: order.word, sub: order.sub } } : {}) }; });
    copy.bookingsAt = now;
  });
}

export function savePapersCopy(owner: string, vehicleId: string, car: string, rows: readonly MyPaper[], now = Date.now()): Promise<void> {
  return change(owner, (copy) => {
    if (rows.length) copy.papers[vehicleId] = { car, rows: rows.map((p) => ({ id: p.id, name: paperName(p), expiresOn: p.expiresOn ?? null })), at: now };
    else delete copy.papers[vehicleId];
  });
}

export function forgetSavedCopy(): Promise<void> {
  const next = queue.then(() => AsyncStorage.removeItem(KEY)).catch(() => undefined);
  queue = next;
  return next;
}
