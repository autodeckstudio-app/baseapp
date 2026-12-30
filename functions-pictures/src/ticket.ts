import type { DocumentData, DocumentReference, DocumentSnapshot, Firestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import type { CarPicture } from "./car-picture.js";

/** The studio picture says what it is in its name, so every app can tell it from a plain photo. */
export const cutPath = (tenantId: string, vehicleId: string, id: string) => `${tenantId}/vehicles/${vehicleId}/cover.cut.${id}.webp`;

type StoredFile = {
  download: () => Promise<[Buffer]>; getMetadata: () => Promise<[{ metadata?: object | undefined }, ...unknown[]]>;
  save: (bytes: Buffer, how: { resumable: boolean; contentType: string; metadata: { metadata: object } }) => Promise<unknown>; delete: (how: { ignoreNotFound: boolean }) => Promise<unknown>;
};
type With = { db: Firestore; bucket: { file: (path: string) => StoredFile }; paint: (photo: Buffer) => Promise<CarPicture>; id: () => string };

type Share = { id: string; make: string; model: string; year: number; paint: string };

/** Asks the office, once per model, year and paint, if others with this car may see the picture. Only with our plate on it. */
async function offer(tenantId: string, share: Share, webp: Buffer, w: With): Promise<void> {
  const row = w.db.collection("carRequests").doc(share.id), now = new Date().toISOString();
  if ((await row.get()).exists) return;
  await w.bucket.file(`${tenantId}/car-library/${share.id}.webp`).save(webp, { resumable: false, contentType: "image/webp", metadata: { metadata: {} } });
  await row.set({ ...share, tenantId, status: "new", kind: "picture", sizeKey: null, times: 1, firstSeenAt: now, lastSeenAt: now });
}

/** Reads the photo, paints it, and puts the picture in its place, but only if the car still wants it. */
export async function paintTicket(ref: DocumentReference, ticket: DocumentData, w: With): Promise<"painted" | "kept" | "gone"> {
  const { tenantId, vehicleId, path, ready, share } = ticket as { tenantId: string; vehicleId: string; path: string; ready?: { jobId: string; ownerId: string }; share?: Share | null };
  try {
    const own = ready ? `${tenantId}/jobs/${ready.jobId}/photos/` : `${tenantId}/vehicles/${vehicleId}/cover.`;
    if (!tenantId || !vehicleId || typeof path !== "string" || !path.startsWith(own) || path.slice(own.length).includes("/")) return "gone";
    const car = w.db.collection("vehicles").doc(vehicleId);
    // The team's photo is only for a car that has no picture, and only while it is still that customer's car.
    const wanted = (now: DocumentSnapshot) => now.exists && now.get("tenantId") === tenantId && (ready ? !now.get("photoUrl") && !now.get("deletedAt") && now.get("ownerId") === ready.ownerId : now.get("photoUrl") === path);
    if (!wanted(await car.get())) return "gone";
    const [photo] = await w.bucket.file(path).download();
    const made = await w.paint(photo);
    if (!made.ok) { logger.info("Car photo kept as it is", { vehicleId, why: made.why }); return "kept"; }
    const next = cutPath(tenantId, vehicleId, w.id());
    const metadata = ready ? { ownerid: ready.ownerId } : (await w.bucket.file(path).getMetadata())[0].metadata ?? {};
    await w.bucket.file(next).save(made.webp, { resumable: false, contentType: "image/webp", metadata: { metadata } });
    const swapped = await w.db.runTransaction(async (tx) => {
      const now = await tx.get(car);
      if (!wanted(now)) return false;
      if (ready) { tx.update(car, { photoUrl: next, updatedAt: new Date().toISOString() }); return true; }
      // The plain photo goes on the car's own clean-up list first, so it is never lost track of.
      const queue = (now.get("photoReapQueue") as object[] | undefined) ?? [];
      tx.update(car, { photoUrl: next, updatedAt: new Date().toISOString(), photoReapQueue: [...queue, { path, kind: "cover", enqueuedAt: new Date().toISOString(), attempts: 0, lastError: null }] });
      return true;
    });
    if (!swapped) { await w.bucket.file(next).delete({ ignoreNotFound: true }); return "gone"; }
    if (share && made.plate) await offer(tenantId, share, made.webp, w).catch((error: unknown) => logger.warn("Car picture not offered", { vehicleId, error: String(error) }));
    if (ready) return "painted";
    // The plain photo shows the real number plate and is no longer needed. If this fails, the clean-up list tries again.
    await w.bucket.file(path).delete({ ignoreNotFound: true })
      .then(() => w.db.runTransaction(async (tx) => { const now = await tx.get(car); if (now.exists) tx.update(car, { photoReapQueue: ((now.get("photoReapQueue") as Array<{ path: string }> | undefined) ?? []).filter((e) => e.path !== path) }); }))
      .catch((error: unknown) => logger.warn("Plain car photo not removed yet", { vehicleId, error: String(error) }));
    logger.info("Car picture made", { vehicleId, plate: made.plate });
    return "painted";
  } finally { await ref.delete(); }
}
