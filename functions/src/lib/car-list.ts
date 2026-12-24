// The shared car list: cars and colours typed by hand wait in carRequests until the office adds them.
import { createHash } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { segmentKey, setAddedCars, squashCar, unlistedParts, type CarAddition, type Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

/** One added thing serves everyone, so a warm server keeps the list for a minute. */
const KEEP_MS = 60_000;
let kept: { tenantId: string; at: number; list: CarAddition[] } | null = null;
export const forgetAddedCars = (): void => { kept = null; };

export async function loadAddedCars(db: Firestore, tenantId: string): Promise<CarAddition[]> {
  if (kept?.tenantId !== tenantId || Date.now() - kept.at > KEEP_MS) {
    const rows = await db.collection(COLLECTIONS.carRequests()).where("tenantId", "==", tenantId).where("status", "==", "added").limit(1000).get();
    kept = { tenantId, at: Date.now(), list: rows.docs.map((d) => d.data()["added"] as CarAddition).filter(Boolean) };
  }
  setAddedCars(kept.list);
  return kept.list;
}

/** For saving a car: the list helps with the size, but a list that will not load never stops a car being saved. */
export async function readyAddedCars(db: Firestore, tenantId: string): Promise<void> {
  try { await loadAddedCars(db, tenantId); }
  catch (error) { setAddedCars([]); console.error("car-list: could not read the added cars", { error: error instanceof Error ? error.message : "unknown" }); }
}

/** Anything can be typed here, so the id is a hash: no slashes, no long names, one row per car or colour. */
export const carRequestId = (tenantId: string, ...words: string[]): string => createHash("sha256").update([tenantId, ...words.map(squashCar)].join("|")).digest("hex").slice(0, 40);

/** Puts a typed car or colour on the office's list. The car is already saved, so a failure here is logged and never shown. */
export async function noteUnlistedCar(db: Firestore, vehicle: Vehicle, byCustomer: boolean): Promise<void> {
  const now = new Date().toISOString(), sizeKey = segmentKey(vehicle.category ?? null);
  for (const part of unlistedParts({ make: vehicle.make ?? "", model: vehicle.model ?? "", color: vehicle.color ?? "" })) {
    const { kind, ...typed } = part;
    const id = carRequestId(vehicle.tenantId, kind, typed.make, typed.model, part.kind === "colour" ? part.colour : "");
    try {
      const ref = db.collection(COLLECTIONS.carRequests()).doc(id);
      await db.runTransaction(async (tx) => {
        const old = await tx.get(ref);
        // The size a customer picked is put right when the office adds the car; the size staff picked stands.
        const cars = kind === "car" && byCustomer ? { sizedByCustomer: FieldValue.arrayUnion(vehicle.id) } : {};
        if (old.exists) { tx.update(ref, { times: FieldValue.increment(1), lastSeenAt: now, ...(((old.data()?.["sizedByCustomer"] as unknown[] | undefined)?.length ?? 0) < 200 ? cars : {}) }); return; }
        tx.set(ref, { id: ref.id, tenantId: vehicle.tenantId, status: "new", kind, ...typed, sizeKey, times: 1, firstSeenAt: now, lastSeenAt: now, ...cars });
      });
    } catch (error) {
      console.error("car-list: could not note a typed car", { id, error: error instanceof Error ? error.message : "unknown" });
    }
  }
}
