import type { DocumentReference, DocumentSnapshot, Firestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";

/** The kinds of work in a booking: what the money rules go by. Older bookings did not save them, so the service is asked. */
export async function bookingKinds(db: Firestore, b: { cancelCategories?: readonly string[] | null; serviceId?: string | null }, read: (ref: DocumentReference) => Promise<DocumentSnapshot> = (ref) => ref.get()): Promise<string[]> {
  if (b.cancelCategories?.length) return [...b.cancelCategories];
  if (!b.serviceId) return [];
  return [String((await read(db.collection(COLLECTIONS.services()).doc(b.serviceId))).data()?.["category"] ?? "")];
}
