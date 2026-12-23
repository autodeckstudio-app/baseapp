// Photos of a car on a visit live at {tenantId}/jobs/{jobId}/photos/{uuid}.{ext}. storage.rules scopes reads
// there to tenant staff and the car's owner through the customerId stamped at issue time, and denies every
// direct client write. Shared by the check-up, arrival and ready photos. The photo a customer sends with a visit
// request uses the same upload and checks under their own folder, which no storage rule opens to clients at all.
import { randomUUID } from "node:crypto";
import { HttpsError } from "firebase-functions/v2/https";
import { getStorage } from "firebase-admin/storage";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const UPLOAD_WINDOW_MS = 10 * 60 * 1000;
// Generous technical ceiling, not a business policy: phone-camera photos are typically well under 5 MB.
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

type PhotoOwner = { tenantId: string; id: string; customerId: string; vehicleId: string };
export const jobPhotoPrefix = (tenantId: string, jobId: string) => `${tenantId}/jobs/${jobId}/photos/`;

export const issueJobPhotoUpload = (job: PhotoOwner, contentType: string) => issuePhotoUpload(jobPhotoPrefix(job.tenantId, job.id), job, contentType);

/** A short-lived signed PUT link for one photo. The client must send exactly `requiredHeaders`. */
export async function issuePhotoUpload(prefix: string, owner: Pick<PhotoOwner, "customerId" | "vehicleId">, contentType: string) {
  const path = `${prefix}${randomUUID()}.${EXT[contentType]}`;
  // x-goog-if-generation-match: 0 makes the URL create-only: GCS answers 412
  // if the object already exists, so the URL cannot overwrite bytes after
  // they were attached (and verified) or the inspection was finalized,
  // closing the same-path overwrite/reuse hole inside the 10-minute window.
  const requiredHeaders = {
    "Content-Type": contentType,
    "x-goog-meta-customerId": owner.customerId,
    "x-goog-meta-vehicleId": owner.vehicleId,
    "x-goog-if-generation-match": "0",
  };
  const [uploadUrl] = await getStorage().bucket().file(path).getSignedUrl({
    version: "v4",
    action: "write",
    expires: Date.now() + UPLOAD_WINDOW_MS,
    contentType,
    extensionHeaders: requiredHeaders,
  });
  return { uploadUrl, path, requiredHeaders };
}

/** Only paths issued under this prefix are accepted, so one visit's or one tenant's photo never lands on another. */
export function assertPhotoPaths(paths: string[], prefix: string): void {
  if (paths.some((p) => !p.startsWith(prefix) || p.includes(".."))) {
    throw new HttpsError("invalid-argument", "Photo paths must come from an upload URL issued for this visit.");
  }
}

/** The path proves nothing alone: the object must exist, carry the customer it was issued for, and be a normal-sized image. */
export async function assertPhotosUploaded(paths: string[], customerId: string): Promise<void> {
  const bucket = getStorage().bucket();
  await Promise.all(paths.map(async (p) => {
    const [meta] = await bucket.file(p).getMetadata().catch(() => {
      throw new HttpsError("not-found", "Photo was not uploaded - PUT the bytes to the issued URL before attaching it.");
    });
    // GCS lowercases custom-metadata keys stamped via signed-URL PUT headers (XML API), so the header lands as
    // "customerid"; SDK and JSON-API writes keep camelCase. Accept both.
    const boundCustomer = meta.metadata?.["customerid"] ?? meta.metadata?.["customerId"];
    if (boundCustomer !== customerId) throw new HttpsError("failed-precondition", "Photo does not belong to this car's customer.");
    if (!Object.hasOwn(EXT, meta.contentType ?? "")) throw new HttpsError("failed-precondition", "Photo is not an allowed image type (jpeg/png/webp).");
    if (Number(meta.size ?? 0) > MAX_PHOTO_BYTES) throw new HttpsError("failed-precondition", "Photo exceeds the 10 MB size limit.");
  }));
}
