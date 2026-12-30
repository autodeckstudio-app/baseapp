// The note that wakes makeCarPicture (functions-pictures). The picture itself is made there, a little later.
import { pictureOf, realCar, sharedPicture, type Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import type { Firestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import { carRequestId } from "./car-list.js";

/** Where a picture everyone may see is kept: apart from the car it came from, with nothing about the owner. */
export const sharedPicturePath = (tenantId: string, id: string): string => `${tenantId}/car-library/${id}.webp`;

/**
 * `ready`: the photo the team took when the work was done. It becomes the car's picture only while the car has none.
 * `share`: we have no picture of this model in this paint yet, so the office is asked if others may see this one.
 */
export function pictureTicket(car: Vehicle, path: string, ready?: { jobId: string }): Record<string, unknown> {
  const is = pictureOf(car);
  return {
    tenantId: car.tenantId, vehicleId: car.id, path, createdAt: new Date().toISOString(),
    share: is && !realCar(car) && !sharedPicture(car) ? { id: carRequestId(car.tenantId, "picture", is.make, is.model, String(is.year), is.paint), ...is } : null,
    ...(ready ? { ready: { jobId: ready.jobId, ownerId: car.ownerId } } : {}),
  };
}

const PLAIN = /\/cover\.(?!cut\.)[^/]+$/;

/**
 * A photo from before the picture maker, or one it never saw: asked for once, when somebody opens it. The mark on the car
 * keeps a photo it could not use from being tried again. Never offered to others: it was added before the app said so.
 */
export async function askForPicture(db: Firestore, vehicleId: string, path: string): Promise<void> {
  if (!PLAIN.test(path)) return;
  const car = db.collection(COLLECTIONS.vehicles()).doc(vehicleId);
  try {
    await db.runTransaction(async (tx) => {
      const now = (await tx.get(car)).data() as Vehicle | undefined;
      if (!now || now.deletedAt || now.photoUrl !== path || now.pictureAsked === path || !path.startsWith(`${now.tenantId}/vehicles/${vehicleId}/`)) return;
      tx.update(car, { pictureAsked: path });
      tx.create(db.collection(COLLECTIONS.carPictures()).doc(), { ...pictureTicket({ ...now, id: vehicleId }, path), share: null });
    });
  } catch (error) { logger.warn("Older car photo not sent to the picture maker", { vehicleId, error: String(error) }); }
}
