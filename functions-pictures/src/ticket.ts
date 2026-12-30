import type { DocumentData, DocumentReference, Firestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import type { CarPicture } from "./car-picture.js";

/** The studio picture says what it is in its name, so every app can tell it from a plain photo. */
export const cutPath = (tenantId: string, vehicleId: string, id: string) => `${tenantId}/vehicles/${vehicleId}/cover.cut.${id}.webp`;

type StoredFile = {
  download: () => Promise<[Buffer]>; getMetadata: () => Promise<[{ metadata?: object | undefined }, ...unknown[]]>;
  save: (bytes: Buffer, how: { resumable: boolean; contentType: string; metadata: { metadata: object } }) => Promise<unknown>; delete: (how: { ignoreNotFound: boolean }) => Promise<unknown>;
};
type With = { db: Firestore; bucket: { file: (path: string) => StoredFile }; paint: (photo: Buffer) => Promise<CarPicture>; id: () => string };

/** Reads the photo, paints it, and puts the picture in its place, but only if that photo is still the car's photo. */
export async function paintTicket(ref: DocumentReference, ticket: DocumentData, w: With): Promise<"painted" | "kept" | "gone"> {
  const { tenantId, vehicleId, path } = ticket as { tenantId: string; vehicleId: string; path: string };
  try {
    const own = `${tenantId}/vehicles/${vehicleId}/cover.`;
    if (!tenantId || !vehicleId || typeof path !== "string" || !path.startsWith(own) || path.slice(own.length).includes("/")) return "gone";
    const car = w.db.collection("vehicles").doc(vehicleId);
    if ((await car.get()).get("photoUrl") !== path) return "gone";
    const [photo] = await w.bucket.file(path).download();
    const made = await w.paint(photo);
    if (!made.ok) { logger.info("Car photo kept as it is", { vehicleId, why: made.why }); return "kept"; }
    const next = cutPath(tenantId, vehicleId, w.id());
    const [meta] = await w.bucket.file(path).getMetadata();
    await w.bucket.file(next).save(made.webp, { resumable: false, contentType: "image/webp", metadata: { metadata: meta.metadata ?? {} } });
    const swapped = await w.db.runTransaction(async (tx) => {
      const now = await tx.get(car);
      if (!now.exists || now.get("photoUrl") !== path || now.get("tenantId") !== tenantId) return false;
      // The plain photo goes on the car's own clean-up list first, so it is never lost track of.
      const queue = (now.get("photoReapQueue") as object[] | undefined) ?? [];
      tx.update(car, { photoUrl: next, updatedAt: new Date().toISOString(), photoReapQueue: [...queue, { path, kind: "cover", enqueuedAt: new Date().toISOString(), attempts: 0, lastError: null }] });
      return true;
    });
    if (!swapped) { await w.bucket.file(next).delete({ ignoreNotFound: true }); return "gone"; }
    // The plain photo shows the real number plate and is no longer needed. If this fails, the clean-up list tries again.
    await w.bucket.file(path).delete({ ignoreNotFound: true })
      .then(() => w.db.runTransaction(async (tx) => { const now = await tx.get(car); if (now.exists) tx.update(car, { photoReapQueue: ((now.get("photoReapQueue") as Array<{ path: string }> | undefined) ?? []).filter((e) => e.path !== path) }); }))
      .catch((error: unknown) => logger.warn("Plain car photo not removed yet", { vehicleId, error: String(error) }));
    logger.info("Car picture made", { vehicleId, plate: made.plate });
    return "painted";
  } finally { await ref.delete(); }
}
