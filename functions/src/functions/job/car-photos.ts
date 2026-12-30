// The car's condition on a visit. Staff note it once when the car comes in (km, marks already there, one photo)
// and may add one photo when it is ready. Two photos per visit is the owner's rule; there are none in between.
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { CarArrival, JobStatus, ServiceJob, Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { issueCarPhotoUploadUrlSchema, saveCarArrivalSchema, saveCarReadyPhotoSchema } from "../../schemas/job.js";
import { readyAddedCars } from "../../lib/car-list.js";
import { pictureTicket } from "../../lib/car-picture-ticket.js";
import { assertPhotoPaths, assertPhotosUploaded, issueJobPhotoUpload, jobPhotoPrefix } from "../../lib/private-photos.js";

const options = { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() };
const CLOSED: JobStatus[] = ["DELIVERED", "CANCELLED"];
const READY: JobStatus[] = ["QUALITY_CHECK", "READY_FOR_DELIVERY"];

function readJob(user: ReturnType<typeof extractUser>, snap: FirebaseFirestore.DocumentSnapshot): ServiceJob {
  if (!snap.exists) throw new HttpsError("not-found", "Job not found.");
  const job = { ...(snap.data() as ServiceJob), id: snap.id };
  assertTenant(user, job.tenantId);
  if (user.claims.role === "studio" && user.claims.studioId !== job.studioId) throw new HttpsError("permission-denied", "Job belongs to a different studio.");
  if (CLOSED.includes(job.status)) throw new HttpsError("failed-precondition", "This visit is closed.");
  return job;
}
const laterThan = (iso: string) => new Date(Math.max(Date.now(), (Date.parse(iso) || 0) + 1)).toISOString();

export const issueCarPhotoUploadUrl = onCall(options, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(issueCarPhotoUploadUrlSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "inspection.photoUpload");
  const job = readJob(user, await getFirestore().collection(COLLECTIONS.jobs()).doc(data.jobId).get());
  return issueJobPhotoUpload(job, data.contentType);
});

/** Saving again replaces the record, so staff can correct a wrong km. The audit log keeps both. */
export const saveCarArrival = onCall(options, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(saveCarArrivalSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.assignBay");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  const first = readJob(user, await ref.get());
  if (data.photo) {
    assertPhotoPaths([data.photo], jobPhotoPrefix(first.tenantId, first.id));
    await assertPhotosUploaded([data.photo], first.customerId);
  }
  return db.runTransaction(async (tx) => {
    const job = readJob(user, await tx.get(ref));
    const carRef = db.collection(COLLECTIONS.vehicles()).doc(job.vehicleId);
    const car = (await tx.get(carRef)).data() as Vehicle | undefined;
    const updatedAt = laterThan(job.updatedAt);
    const arrival: CarArrival = { at: job.arrival?.at ?? updatedAt, odometer: data.odometer, damage: data.damage, photo: data.photo ?? job.arrival?.photo ?? null };
    tx.update(ref, { arrival, updatedAt });
    if (data.odometer !== null && car && car.tenantId === job.tenantId && car.ownerId === job.customerId && !car.deletedAt && car.odometer !== data.odometer) {
      tx.update(carRef, { odometer: data.odometer, updatedAt });
    }
    writeAuditLog(tx, {
      action: "job.arrival_saved",
      entityType: "ServiceJob",
      entityId: job.id,
      user,
      studioId: job.studioId,
      before: { odometer: job.arrival?.odometer ?? null, damage: job.arrival?.damage ?? null, photo: Boolean(job.arrival?.photo) },
      after: { odometer: arrival.odometer, damage: arrival.damage, photo: Boolean(arrival.photo) },
    });
    return { arrival, updatedAt };
  });
});

export const saveCarReadyPhoto = onCall(options, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(saveCarReadyPhotoSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.assignBay");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  const first = readJob(user, await ref.get());
  assertPhotoPaths([data.photo], jobPhotoPrefix(first.tenantId, first.id));
  await assertPhotosUploaded([data.photo], first.customerId);
  await readyAddedCars(db, first.tenantId);
  return db.runTransaction(async (tx) => {
    const job = readJob(user, await tx.get(ref));
    if (!READY.includes(job.status)) throw new HttpsError("failed-precondition", "Add this photo once the work is done.");
    const car = (await tx.get(db.collection(COLLECTIONS.vehicles()).doc(job.vehicleId))).data() as Vehicle | undefined;
    const updatedAt = laterThan(job.updatedAt);
    const readyPhoto = { at: updatedAt, path: data.photo };
    tx.update(ref, { readyPhoto, updatedAt });
    // A car without a picture gets this one, clean and finished. The photo itself stays with the visit.
    if (car && !car.photoUrl && !car.deletedAt && car.tenantId === job.tenantId && car.ownerId === job.customerId) {
      tx.create(db.collection(COLLECTIONS.carPictures()).doc(), pictureTicket({ ...car, id: job.vehicleId }, data.photo, { jobId: job.id }));
    }
    writeAuditLog(tx, { action: "job.ready_photo_saved", entityType: "ServiceJob", entityId: job.id, user, studioId: job.studioId, before: { photo: Boolean(job.readyPhoto) }, after: { photo: true } });
    return { readyPhoto, updatedAt };
  });
});
