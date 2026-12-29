import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { finalChecksForServices, type FinalCheckTicks, type Service, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { saveJobFinalChecksSchema } from "../../schemas/job.js";

// Partial saves are normal: staff tick some checks, leave, and come back later. Ticks keep who and when.
// This never blocks Mark ready: advanceJobStatus does not read finalChecks (owner decision: warn only).
export const saveJobFinalChecks = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(saveJobFinalChecksSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.assignBay");

  const db = getFirestore();
  const jobRef = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  const first = await jobRef.get();
  if (!first.exists) throw new HttpsError("not-found", "Job not found.");
  const firstJob = first.data() as ServiceJob;
  assertTenant(user, firstJob.tenantId);
  if (user.claims.role === "studio" && user.claims.studioId !== firstJob.studioId) {
    throw new HttpsError("permission-denied", "Job belongs to a different studio.");
  }

  const serviceIds = [...new Set([firstJob.serviceId, ...(firstJob.lines ?? []).map((l) => l.serviceId)])];
  const serviceSnaps = await Promise.all(serviceIds.map((id) => db.collection(COLLECTIONS.services()).doc(id).get()));
  const services = serviceSnaps.filter((s) => s.exists).map((s) => s.data() as Service);
  if (services.length === 0) throw new HttpsError("failed-precondition", "Service not found for this job.");
  const valid = new Set(finalChecksForServices(services).map((x) => x.id));
  const tickIds = data.tick ?? [];
  const untickIds = data.untick ?? [];
  // Only checks on today's list can be ticked. An untick is allowed for any check already ticked on the job,
  // even if the service's checklist changed since (QA-01); an untick of an unknown, unticked id is a no-op.
  for (const id of tickIds) {
    if (!valid.has(id)) throw new HttpsError("invalid-argument", "That check does not belong to this job.");
  }

  const byName = user.displayName || user.email || `Account ${user.uid.slice(0, 8)}`;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(jobRef);
    // Taken after the read, so the last save to land also has the newest time.
    const now = new Date().toISOString();
    if (!snap.exists) throw new HttpsError("not-found", "Job not found.");
    const job = snap.data() as ServiceJob;
    assertTenant(user, job.tenantId);
    if (job.status === "DELIVERED" || job.status === "CANCELLED" || job.status === "PENDING_VEHICLE" || job.status === "STANDBY") {
      throw new HttpsError("failed-precondition", "Final checks can only be saved while the car is in the studio.");
    }
    const before: FinalCheckTicks = job.finalChecks ?? {};
    const patch: Record<string, unknown> = { updatedAt: now };
    const added: string[] = [];
    const removed: string[] = [];
    for (const id of tickIds) {
      if (before[id] || added.includes(id)) continue; // already ticked: keep the first who and when
      patch[`finalChecks.${id}`] = { at: now, by: user.uid, byName };
      added.push(id);
    }
    for (const id of untickIds) {
      if (!Object.prototype.hasOwnProperty.call(before, id) || !before[id] || removed.includes(id) || added.includes(id)) continue;
      patch[`finalChecks.${id}`] = FieldValue.delete();
      removed.push(id);
    }
    if (added.length === 0 && removed.length === 0) return;
    tx.update(jobRef, patch);
    writeAuditLog(tx, {
      action: "job.final_checks_saved",
      entityType: "ServiceJob",
      entityId: job.id,
      user,
      studioId: job.studioId,
      before: { ticked: Object.keys(before).length },
      after: { ticked: Object.keys(before).length + added.length - removed.length, registrationNumber: job.vehicleSnapshot?.registrationNumber ?? "" },
      metadata: { added, removed },
    });
  });
  const done = (await jobRef.get()).data() as ServiceJob;
  return { finalChecks: done.finalChecks ?? {}, updatedAt: done.updatedAt };
});
