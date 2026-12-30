// The note that wakes makeCarPicture (functions-pictures). The picture itself is made there, a little later.
import { pictureOf, realCar, sharedPicture, type Vehicle } from "@autodeck/core";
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
