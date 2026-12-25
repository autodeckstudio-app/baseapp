import { shouldEnforceAppCheck } from "../../lib/environment.js";
import {carStay,hasReleasedBay,isOutside} from "@autodeck/core";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import type { ServiceJob, StudioConfig, Service } from "@autodeck/core";
import { MAX_SERVICE_SPAN_DAYS } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { assignBaySchema } from "../../schemas/job.js";
import {
  buildOccupiedInterval,
  hasConflict,
  type OccupiedInterval,
} from "../../lib/availability.js";
import { computeScheduleEnd, openMinutesBetween, utcToLocalDate, utcToLocalTime } from "../../lib/schedule.js";
import { readBayTypeLocks, writeBayTypeLocks, cancelledHeldJobIds } from "../../lib/bay-type-lock.js";
import { isReservationBackedPending } from "@autodeck/core";
import { activeReservationsForBays, BAY_RESERVATIONS, releaseReservations } from "../../lib/bay-reservations.js";
import { addDays } from "../../lib/schedule.js";

export const assignBay = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(assignBaySchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.assignBay");

  const db = getFirestore();
  const jobSnap = await db.collection(COLLECTIONS.jobs()).doc(data.jobId).get();
  if (!jobSnap.exists) throw new HttpsError("not-found", "Job not found.");
  const job = jobSnap.data() as ServiceJob;

  assertTenant(user, job.tenantId);

  if (user.claims.role === "studio" && user.claims.studioId !== job.studioId) {
    throw new HttpsError("permission-denied", "Job belongs to a different studio.");
  }

  if(job.visitId)throw new HttpsError('failed-precondition','Review every attached visit service before moving this car.');
  if (job.status === "STANDBY") throw new HttpsError("failed-precondition", "Admit standby through the waiting queue, not bay reassignment.");

  if (job.status === "DELIVERED" || job.status === "CANCELLED") {
    throw new HttpsError(
      "failed-precondition",
      `Cannot reassign bay for a job with status '${job.status}'.`,
    );
  }

  // Verify the new bay exists, is active, and is compatible with the job's
  // service (Phase 5B P1-2 fix — this check was previously entirely absent,
  // unlike createWalkinJob/createBooking, letting a bay be assigned to a job
  // whose service it can't actually serve).
  const lineIds = [...new Set([job.serviceId, ...(job.lines ?? []).map((l) => l.serviceId)])];
  const [configSnap, ...serviceSnaps] = await Promise.all([
    db.collection(COLLECTIONS.studioConfig()).doc(job.studioId).get(),
    ...lineIds.map((id) => db.collection(COLLECTIONS.services()).doc(id).get()),
  ]);
  const serviceSnap = serviceSnaps[0]!;
  if (!configSnap.exists) throw new HttpsError("not-found", "Studio config not found.");
  if (!serviceSnap.exists) throw new HttpsError("not-found", "Service not found.");
  const config = configSnap.data() as StudioConfig;
  const service = serviceSnap.data() as Service;

  const bay = config.bays.find((b) => b.id === data.bayId);
  if (!bay) throw new HttpsError("not-found", "Bay not found in studio configuration.");
  if (!bay.active) throw new HttpsError("failed-precondition", "Target bay is not active.");
  // A car booked for a repair and film works in a garage bay first and a film bay after: any service on it counts.
  const minutesIn = (type: string) => lineIds.reduce((sum, id, i) => ((serviceSnaps[i]?.data() as Service | undefined)?.requiredBayType === type ? sum + ((job.lines ?? []).find((l) => l.serviceId === id)?.durationMinutes ?? 0) : sum), 0);
  const nextStage = bay.bayType !== service.requiredBayType || config.bays.find((b) => b.id === job.bayId)?.bayType !== bay.bayType;
  if (!serviceSnaps.some((s) => (s.data() as Service | undefined)?.requiredBayType === bay.bayType)) {
    throw new HttpsError(
      "failed-precondition",
      `Bay type '${bay.bayType}' is not compatible with service requiring '${service.requiredBayType}'.`,
    );
  }

  // A car drying outside can come back into a bay (its next service, or a touch-up). A car that is ready cannot.
  const back=isOutside(job);
  if(hasReleasedBay(job)&&!back)throw new HttpsError("failed-precondition","This bay was released as empty. Do not move the car back into a working bay without a new capacity-checked visit.");
  const previousBayId = job.bayId;
  const now = new Date().toISOString();

  await db.runTransaction(async (tx) => {
    const freshSnap = await tx.get(db.collection(COLLECTIONS.jobs()).doc(data.jobId));
    const fresh = freshSnap.data() as ServiceJob | undefined;
    if (!fresh || fresh.visitId!==job.visitId || hasReleasedBay(fresh) !== back || fresh.status === "STANDBY" || fresh.status === "DELIVERED" || fresh.status === "CANCELLED" || fresh.status !== job.status || fresh.bayId !== job.bayId || fresh.scheduledAt !== job.scheduledAt) {
      throw new HttpsError("failed-precondition", "Job changed. Reload it before assigning a bay.");
    }

    // Deterministic-document touch for the target bay — same bayLocks
    // pattern as createBooking.ts/createWalkinJob.ts (Phase 5B fix).
    // Consistent mapping inside the transaction: the target bay must still be active and of the same type.
    const txConfig = (await tx.get(db.collection(COLLECTIONS.studioConfig()).doc(job.studioId))).data() as StudioConfig | undefined;
    const txBay = txConfig?.bays.find((b) => b.id === data.bayId);
    if (!txBay || !txBay.active || txBay.bayType !== bay.bayType) throw new HttpsError("aborted", "Studio bays changed. Reload before assigning a bay.");
    // Type lock before any occupancy read (consistent order; see lib/bay-type-lock.ts).
    const typeLocks = await readBayTypeLocks(tx, db, job.tenantId, job.studioId, [bay.bayType]);
    const bayLockRef = db
      .collection(COLLECTIONS.bayLocks())
      .doc(`${job.tenantId}__${job.studioId}__${data.bayId}`);
    await tx.get(bayLockRef);

    // Occupancy/conflict check against the job's own scheduled window
    // (Phase 5B P1-2 fix — this function previously performed NO conflict
    // check at all, unlike createWalkinJob/createBooking, letting the same
    // bay be assigned to two overlapping jobs and silently corrupting the
    // one-job-per-bay invariant the availability engine depends on).
    const rangeStartDate = addDays(job.scheduledDate, -MAX_SERVICE_SPAN_DAYS);
    const rangeEndDate = addDays(job.scheduledDate, MAX_SERVICE_SPAN_DAYS);
    const activeJobsSnap = await tx.get(
      db
        .collection(COLLECTIONS.jobs())
        .where("studioId", "==", job.studioId)
        .where("bayId", "==", data.bayId)
        .where("scheduledDate", ">=", rangeStartDate)
        .where("scheduledDate", "<=", rangeEndDate),
    );

    // Physical safety for immediate release/reuse. Do not equate an old
    // estimate with a bay being empty. Keep the existing schedule check too.
    const nowMs=Date.parse(now);
    const targetPresent=job.status!=="PENDING_VEHICLE" || (nowMs>=Date.parse(job.scheduledAt)&&nowMs<Date.parse(job.estimatedEndAt));
    if(targetPresent){
      const present=await tx.get(db.collection(COLLECTIONS.jobs()).where("studioId","==",job.studioId).where("bayId","==",data.bayId).where("status","in",["VEHICLE_RECEIVED","IN_PROGRESS","QUALITY_CHECK","READY_FOR_DELIVERY"]));
      if(present.docs.some(d=>d.id!==data.jobId&&!hasReleasedBay(d.data() as ServiceJob)))throw new HttpsError("resource-exhausted","That bay still has a car in it. Move that car first, or pick another bay.");
    }

    const actualStart=targetPresent?new Date(Math.max(nowMs,Date.parse(job.scheduledAt))):new Date(job.scheduledAt);
    // Back from drying: only the work that was still planned when it went out, one hour at the least.
    const minutes=back?Math.max(60,openMinutesBetween(new Date(fresh.bayReleasedAt!),new Date(job.estimatedEndAt),config.operatingHours,config.holidays,config.timezone)):nextStage?minutesIn(bay.bayType)||job.estimatedDurationMinutes:job.estimatedDurationMinutes;
    const actualEnd=targetPresent?computeScheduleEnd(actualStart,minutes,config.operatingHours,config.holidays,config.timezone):new Date(job.estimatedEndAt);
    const occupied: OccupiedInterval[] = [];
    for (const doc of activeJobsSnap.docs) {
      if (doc.id === data.jobId) continue; // the job being reassigned never conflicts with itself
      const otherJob = doc.data() as ServiceJob;
      if (hasReleasedBay(otherJob)||otherJob.status === "CANCELLED" || otherJob.status === "DELIVERED" || isReservationBackedPending(otherJob)) continue;
      if(targetPresent&&otherJob.status==="PENDING_VEHICLE"&&Date.parse(otherJob.estimatedEndAt)<=nowMs)continue;
      occupied.push(buildOccupiedInterval(otherJob.scheduledAt, otherJob.estimatedEndAt));
    }

    // A car whose booking was cancelled while in the target bay still occupies it.
    if ((await cancelledHeldJobIds((q) => tx.get(q), db, job.studioId, data.bayId)).some((id) => id !== data.jobId)) throw new HttpsError("resource-exhausted", "That bay still has a car in it. Move that car first, or pick another bay.");
    // Other bookings' stage reservations on the target bay are planned occupancy too.
    for (const i of (await activeReservationsForBays((q) => tx.get(q), db, job.studioId, [data.bayId], job.bookingId ?? undefined)).get(data.bayId) ?? []) occupied.push(i);
    if (hasConflict(actualStart,actualEnd,occupied)) {
      throw new HttpsError(
        "resource-exhausted",
        "Target bay is occupied for this job's scheduled window. Please select a different bay.",
      );
    }

    // The car has moved on: its booking no longer holds the bay it left, or another bay of the kind it is in now.
    const kept = targetPresent && job.bookingId && job.bayReservationIds?.length ? (await tx.get(db.collection(BAY_RESERVATIONS).where("bookingId", "==", job.bookingId).where("status", "==", "active"))).docs : [];
    const freed = kept.filter((d) => { const r = d.data(); return r["bayId"] !== data.bayId && (r["bayId"] === previousBayId || r["bayType"] === bay.bayType); }).map((d) => d.ref);

    // Back in a bay: the bay is held again until the new end, and the car never goes home sooner than was promised.
    const endDate = utcToLocalDate(actualEnd, config.timezone);
    const again = back && fresh.stay ? carStay(fresh.stay.days, fresh.scheduledDate, endDate, config) : null;
    const returned = back ? { bayReleasedAt: FieldValue.delete(), bayReleasedBy: FieldValue.delete(), estimatedEndAt: actualEnd.toISOString(), estimatedEndDate: endDate, ...(again ? { stay: again } : {}) } : {};
    tx.update(db.collection(COLLECTIONS.jobs()).doc(data.jobId), {
      bayId: data.bayId,
      ...returned,
      updatedAt: now,
    });

    releaseReservations(tx, freed, user.uid, now);

    // Also update the linked booking's bayId
    if (job.bookingId) {
      tx.update(db.collection(COLLECTIONS.bookings()).doc(job.bookingId), {
        bayId: data.bayId,
        ...returned,
        ...(back ? { estimatedEndTime: utcToLocalTime(actualEnd, config.timezone) } : {}),
        updatedAt: now,
      });
    }

    // Write the bay lock read above — forces Firestore to detect a conflict
    // and retry a genuinely concurrent second caller racing for this bay.
    tx.set(bayLockRef, { lastAssignedAt: now });
    writeBayTypeLocks(tx, typeLocks, now);

    writeAuditLog(tx, {
      action: "job.bay_reassigned",
      entityType: "ServiceJob",
      entityId: data.jobId,
      user,
      studioId: job.studioId,
      before: { bayId: previousBayId },
      after: { bayId: data.bayId, reason: data.reason ?? null, ...(back ? { backFromDrying: true } : {}) },
    });
  }, { maxAttempts: 10 });

  return { jobId: data.jobId, previousBayId, newBayId: data.bayId };
});
