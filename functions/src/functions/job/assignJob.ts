import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { carLead, movesCars, type Employee, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { ownRoster } from "../../lib/roster.js";
import { assignJobSchema } from "../../schemas/job.js";

/** Takes a car, hands it to someone else, or gives it back to the floor. It never moves the car or changes its price. */
export const assignJob = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(assignJobSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.assign");
  const me = await ownRoster(user);
  const db = getFirestore(), ref = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  return db.runTransaction(async (tx) => {
    const job = (await tx.get(ref)).data() as ServiceJob | undefined;
    if (!job || job.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Car not found.");
    if (user.claims.role === "studio" && user.claims.studioId !== job.studioId) throw new HttpsError("permission-denied", "This car is in another studio.");
    if (job.status === "DELIVERED" || job.status === "CANCELLED") throw new HttpsError("failed-precondition", "This visit is over.");
    const was = carLead(job);
    if ((was?.id ?? null) === data.employeeId) return { jobId: job.id, lead: was };
    if ((was?.id ?? null) !== data.expected) throw new HttpsError("aborted", was ? `${was.name} has this car now.` : "This car was given back. Try again.");
    // A garage helper takes a free car or gives their own back. Moving a car between people is the manager's call.
    if (me && !movesCars(me) && ((was && was.id !== me.id) || (data.employeeId && data.employeeId !== me.id))) throw new HttpsError("permission-denied", "Ask the garage manager to move this car.");
    let to: Employee | null = null;
    if (data.employeeId) {
      to = ((await tx.get(db.collection(COLLECTIONS.employees()).doc(data.employeeId))).data() as Employee | undefined) ?? null;
      if (!to || to.tenantId !== job.tenantId || to.studioId !== job.studioId || !to.active || to.role !== "studio") throw new HttpsError("failed-precondition", "This person is not on the team now.");
    }
    tx.update(ref, { assignedEmployeeId: to?.id ?? null, leadName: to?.name ?? null, updatedAt: new Date().toISOString() });
    writeAuditLog(tx, {
      action: "job.assigned", entityType: "ServiceJob", entityId: job.id, user, studioId: job.studioId,
      before: { name: was?.name ?? null }, after: { name: to?.name ?? null, registrationNumber: job.vehicleSnapshot?.registrationNumber ?? "" },
      metadata: { from: was?.id ?? null, to: to?.id ?? null, toUid: to?.authUid ?? "" },
    });
    return { jobId: job.id, lead: to ? { id: to.id, name: to.name } : null };
  });
});
