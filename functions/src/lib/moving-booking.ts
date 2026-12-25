// The booking a new time is being picked for (rescheduleBooking, getAvailability). Its saved length counts, not the
// service's usual one: extras and an agreed quote make a visit longer or shorter.
import { HttpsError } from "firebase-functions/v2/https";
import type { Firestore } from "firebase-admin/firestore";
import { inWorkOrder, type Booking, type Service } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

/** Every service of the visit in the order the work is done, when it needs more than one kind of bay. Null when one bay does it all. */
export async function moreThanOneBay(db: Firestore, booking: Pick<Booking, "serviceId" | "lines">, main: Service): Promise<Service[] | null> {
  const ids = (booking.lines ?? []).map((l) => l.serviceId).filter((id) => id !== booking.serviceId);
  if (!ids.length) return null;
  const snaps = await Promise.all(ids.map((id) => db.collection(COLLECTIONS.services()).doc(id).get()));
  const all = [{ ...main, id: booking.serviceId }, ...snaps.flatMap((s) => (s.exists ? [{ ...(s.data() as Service), id: s.id }] : []))];
  if (all.some((s) => s.tenantId !== main.tenantId)) throw new HttpsError("permission-denied", "Cross-tenant access denied.");
  if (new Set(all.map((s) => s.requiredBayType)).size < 2) return null;
  if (all.length !== ids.length + 1) throw new HttpsError("failed-precondition", "A service in this booking is no longer offered. Ask the office to pick the time.");
  return inWorkOrder(all);
}
