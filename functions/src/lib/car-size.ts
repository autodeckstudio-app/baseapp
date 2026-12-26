// Saves the size a car really is: on the visit, and on the car itself so its next price is right from the start.
import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { ServiceJob, Vehicle, VehicleCategory } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

/** Reads first. Returns the writes, to run after every other read of the transaction. */
export async function prepareCarSize(tx: Transaction, db: Firestore, job: ServiceJob, size: VehicleCategory, now: string): Promise<() => void> {
  const carRef = db.collection(COLLECTIONS.vehicles()).doc(job.vehicleId);
  const car = (await tx.get(carRef)).data() as Vehicle | undefined;
  return () => {
    tx.update(db.collection(COLLECTIONS.jobs()).doc(job.id), { carSize: size, updatedAt: now });
    if (car && car.tenantId === job.tenantId && car.ownerId === job.customerId && !car.deletedAt) tx.update(carRef, { category: size, updatedAt: now });
  };
}
