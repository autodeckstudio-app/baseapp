import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { checksAnswered, type FinalCheckTicks, type FittedWork, type ServiceJob, type WorkTicks } from "@autodeck/core";
import { COLLECTIONS, SUBCOLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { correctFitted, sameBefore } from "../../lib/finish-work-record.js";
import { readJobCard } from "../../lib/job-card-read.js";
import { leadOf, takeIfFree } from "../../lib/car-lead.js";
import { saveJobWorkSchema } from "../../schemas/job.js";

// The job card's ticks. A tick keeps who and when, also answers the final check it stands for, and never moves the car:
// the car moves only when staff press the stage button. The formal work record is written from these ticks when the car
// is marked ready (lib/finish-work-record.ts); after that only the product fitted can be corrected, until handover.
export const saveJobWork = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(saveJobWorkSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.assignBay");
  const db = getFirestore(), ref = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  const lead = await leadOf(user);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Job not found.");
    const job = { ...(snap.data() as ServiceJob), id: snap.id };
    assertTenant(user, job.tenantId);
    if (user.claims.role === "studio" && user.claims.studioId !== job.studioId) throw new HttpsError("permission-denied", "Job belongs to a different studio.");
    // A car that is ready can still have the product on its card put right, until it goes home.
    const correcting = job.status === "READY_FOR_DELIVERY" && data.fitted !== undefined && !data.tick?.length && !data.untick?.length && !data.waiting;
    if (!correcting && job.status !== "IN_PROGRESS" && job.status !== "QUALITY_CHECK") throw new HttpsError("failed-precondition", "Start the work before ticking it.");
    const { parts, services } = await readJobCard(tx, db, job);
    const steps = new Map(parts.flatMap((p) => p.steps).map((s) => [s.id, s]));
    const known = (id: string) => { const s = steps.get(id); if (!s) throw new HttpsError("invalid-argument", "That work is not on this car."); return s; };

    const now = new Date().toISOString();
    const who = { at: now, by: user.uid, byName: user.displayName || user.email || `Account ${user.uid.slice(0, 8)}` };
    const work: WorkTicks = { ...(job.workSteps ?? {}) }, checks: FinalCheckTicks = { ...(job.finalChecks ?? {}) };
    const added: string[] = [], removed: string[] = [];
    for (const id of new Set(data.tick)) {
      known(id);
      if (work[id] && work[id]!.waiting === undefined) continue; // the first who and when stay
      work[id] = who; added.push(id);
    }
    // An untick is allowed for anything ticked before, even if the list changed since.
    for (const id of new Set(data.untick)) if (work[id] && !added.includes(id)) { delete work[id]; removed.push(id); }
    if (data.waiting) {
      const { step, note } = data.waiting;
      if (!known(step).part) throw new HttpsError("invalid-argument", "Only a part can be waited for.");
      if (work[step] && work[step]!.waiting === undefined) throw new HttpsError("failed-precondition", "This part is already fitted.");
      if (note) work[step] = { ...who, waiting: note }; else delete work[step];
    }
    for (const id of checksAnswered(parts, services, added)) if (!checks[id]) checks[id] = who;
    const still = new Set(checksAnswered(parts, services, Object.keys(work).filter((id) => work[id]!.waiting === undefined)));
    for (const id of checksAnswered(parts, services, removed)) if (!still.has(id)) delete checks[id];

    let fitted = job.fitted, correctRecord: (() => void) | null = null;
    if (data.fitted) {
      const part = parts.find((p) => p.lineId === data.fitted!.lineId);
      if (!part?.fits) throw new HttpsError("invalid-argument", "Nothing is fitted on this work.");
      const { lineId, name, area, roll } = data.fitted, others = Object.fromEntries(Object.entries(fitted ?? {}).filter(([id]) => id !== lineId));
      const replaces = data.fitted.replaces !== undefined ? data.fitted.replaces : sameBefore(await tx.get(db.collection(SUBCOLLECTIONS.vehicleProtections(job.vehicleId))), job, { kind: part.fits.kind, area }, others);
      if (replaces) {
        const old = (await tx.get(db.collection(SUBCOLLECTIONS.vehicleProtections(job.vehicleId)).doc(replaces.id))).data();
        if (!old || old["tenantId"] !== job.tenantId || old["customerId"] !== job.customerId || old["kind"] !== part.fits.kind || (old["lifecycle"] ?? "current") !== "current" || (old["revision"] ?? 0) !== replaces.revision || old["coverage"] !== area)
          throw new HttpsError("failed-precondition", "The old film on this car changed. Open the card again.");
        if (Object.values(others).some((f) => f.replaces?.id === replaces.id)) throw new HttpsError("failed-precondition", "That old film is already named on another line.");
      }
      const next: FittedWork = { name, kind: part.fits.kind, area, replaces, ...(roll ? { roll } : {}), ...who };
      fitted = { ...(fitted ?? {}), [lineId]: next };
      if (correcting) correctRecord = await correctFitted(tx, db, job, user, now, lineId, next);
    }
    correctRecord?.();
    tx.update(ref, { ...(added.length ? takeIfFree(job, lead) : {}), workSteps: work, finalChecks: checks, ...(fitted ? { fitted } : {}), updatedAt: now });
    writeAuditLog(tx, {
      action: "job.work_saved", entityType: "ServiceJob", entityId: job.id, user, studioId: job.studioId,
      before: { ticked: Object.keys(job.workSteps ?? {}).length },
      after: { ticked: Object.keys(work).length, registrationNumber: job.vehicleSnapshot?.registrationNumber ?? "" },
      metadata: { added, removed, ...(data.waiting ? { waiting: data.waiting } : {}), ...(data.fitted ? { fitted: data.fitted } : {}) },
    });
    // The stage button names the job version it acts on, so the caller gets the new one.
    return { workSteps: work, finalChecks: checks, fitted: fitted ?? {}, updatedAt: now };
  }, { maxAttempts: 10 });
});
