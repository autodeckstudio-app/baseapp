// What customers sent that waits for the office, together with the car it is about. Without that car nobody can finish it.
import type { DocumentReference, Firestore, QueryDocumentSnapshot } from "firebase-admin/firestore";
import type { Vehicle } from "@autodeck/core";
import { COLLECTIONS, COLLECTION_GROUPS } from "@autodeck/database";

/** Waiting work stays small, so one read of this size sees all of it. */
const MANY = 500;
export interface Waiting { doc: QueryDocumentSnapshot; vehicleId: string; car: Vehicle | null }

async function withCars(db: Firestore, tenantId: string, rows: { doc: QueryDocumentSnapshot; vehicleId: string }[]): Promise<Waiting[]> {
  const ids = [...new Set(rows.map((r) => r.vehicleId).filter(Boolean))];
  const refs: DocumentReference[] = ids.map((id) => db.collection(COLLECTIONS.vehicles()).doc(id));
  const cars = new Map((refs.length ? await db.getAll(...refs) : []).map((d) => [d.id, d.data() as Vehicle | undefined]));
  return rows.map((r) => { const car = cars.get(r.vehicleId); return { ...r, car: car && !car.deletedAt && car.tenantId === tenantId ? car : null }; });
}

export async function waitingPapers(db: Firestore, tenantId: string): Promise<Waiting[]> {
  const snap = await db.collection(COLLECTIONS.papers()).where("tenantId", "==", tenantId).where("status", "==", "PENDING").limit(MANY).get();
  return withCars(db, tenantId, snap.docs.filter((d) => !d.get("supersededAt")).map((doc) => ({ doc, vehicleId: String(doc.get("vehicleId") ?? "") })));
}

/** Films and coatings a customer added, kept under each car. One the studio has since replaced or taken off is history. */
export async function waitingFilms(db: Firestore, tenantId: string): Promise<Waiting[]> {
  const snap = await db.collectionGroup(COLLECTION_GROUPS.protections).where("tenantId", "==", tenantId).where("status", "==", "unverified").limit(MANY).get();
  return withCars(db, tenantId, snap.docs.filter((d) => (d.get("lifecycle") ?? "current") === "current").map((doc) => ({ doc, vehicleId: doc.ref.parent.parent?.id ?? "" })));
}
