import { onCall, HttpsError } from "firebase-functions/v2/https";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { isPayLaterRequest, jobDuePaise, type AdminApprovalRequest, type ServiceJob, type SharedVisit } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { setPayLaterSchema } from "../../schemas/job.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

/**
 * The office lets one car (every service on its shared bill) go home before it is paid for (owner, 23 Dec 2026). No day limit: the amount stays on
 * "To collect" and in the daily alert until it is paid. Nothing about the price or the bill changes here, and a part
 * that must be paid before fitting still must be. Staff questions about the same car are answered in the same write.
 */
export const setPayLater = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(setPayLaterSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.payLater");

  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  const refuse = (message: string): never => { throw new HttpsError("failed-precondition", message); };
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Job not found.");
    const job = snap.data() as ServiceJob;
    assertTenant(user, job.tenantId);
    // Services on one shared visit bill go home together, so one yes covers all of them.
    const visit = job.visitId ? (await tx.get(db.collection(COLLECTIONS.carVisits()).doc(job.visitId))).data() as SharedVisit | undefined : null;
    if (job.visitId && (!visit || visit.tenantId !== job.tenantId || !visit.jobIds.includes(job.id))) refuse("This visit needs a check first. Reload and try again.");
    const members = visit
      ? await Promise.all(visit.jobIds.map(async (id) => (await tx.get(db.collection(COLLECTIONS.jobs()).doc(id))).data() as ServiceJob | undefined))
      : [job];
    const active = members.flatMap((m) => {
      if (!m || m.tenantId !== job.tenantId || m.visitId !== job.visitId) return refuse("This visit needs a check first. Reload and try again.");
      return m.status === "CANCELLED" ? [] : [m];
    });
    const duePaise = active.reduce((sum, m) => sum + jobDuePaise(m), 0);
    const change = active.filter((m) => !!m.payLater !== data.allow && (!data.allow || jobDuePaise(m) > 0));
    const asks = data.allow && active.length
      ? (await tx.get(db.collection(COLLECTIONS.adminApprovalRequests()).where("tenantId", "==", job.tenantId).where("targetId", "in", active.map((m) => m.id)).where("status", "==", "pending"))).docs
          .filter((d) => isPayLaterRequest(d.data() as AdminApprovalRequest))
      : [];
    if (!change.length && !asks.length && active.length && (duePaise > 0 || !data.allow)) return { jobId: data.jobId, payLater: data.allow, duePaise };
    if (job.status === "CANCELLED" || !active.length) refuse("This visit is cancelled.");
    if (change.some((m) => m.status === "DELIVERED")) refuse("This car has already gone home.");
    if (visit?.activeHandoverId) refuse("This car is being handed over now. Finish that first.");
    if (data.allow) {
      if (active.some((m) => m.cashReconciliationId)) refuse("Cash on this visit is being checked. Finish that first.");
      if (duePaise <= 0) refuse("There is nothing left to pay on this visit.");
    }
    const now = new Date(Math.max(Date.now(), ...change.map((m) => (Date.parse(m.updatedAt) || 0) + 1))).toISOString();
    const note = data.note?.trim() || null;
    for (const m of change) {
      tx.update(db.collection(COLLECTIONS.jobs()).doc(m.id), { payLater: data.allow ? { at: now, by: user.uid, note } : FieldValue.delete(), updatedAt: now });
    }
    if (change.length) writeAuditLog(tx, {
      action: data.allow ? "job.pay_later_allowed" : "job.pay_later_removed",
      entityType: "ServiceJob",
      entityId: data.jobId,
      user,
      studioId: job.studioId,
      before: { payLater: !data.allow },
      after: { payLater: data.allow, duePaise, ...(visit ? { visitId: visit.id, jobIds: change.map((m) => m.id) } : {}), ...(note ? { note } : {}) },
    });
    for (const d of asks) {
      tx.update(d.ref, { status: "approved", respondedAt: now, respondedBy: user.uid, responseNote: note, updatedAt: now });
      writeAuditLog(tx, { action: "adminApproval.approved", entityType: "AdminApprovalRequest", entityId: d.id, user, studioId: job.studioId, before: { status: "pending" }, after: { status: "approved" } });
    }
    return { jobId: data.jobId, payLater: data.allow, duePaise };
  });
});
