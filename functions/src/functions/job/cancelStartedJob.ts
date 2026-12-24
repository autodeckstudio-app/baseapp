import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { hasReleasedBay } from "@autodeck/core";
import type { Booking, Invoice, Payment, ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { cancelStartedJobSchema } from "../../schemas/job.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

/** Stages where the car is in the studio, so its bay stays held until staff confirm it has left. */
const CAR_ON_SITE = ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"];

/**
 * Office cancel for a job at any stage before delivery (QA 3 Dec 2026: D1, D2, D13, D27).
 * Money first: a job with a completed or open payment is refused, because the refund path is what
 * moves money and keeps Payments and Day close true. An unpaid bill on the job is voided in the same
 * write so no orphan invoice is left. Every cancel is audit-logged with its reason.
 */
export const cancelStartedJob = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(cancelStartedJobSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.cancel");

  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Job not found.");
    const job = snap.data() as ServiceJob;
    assertTenant(user, job.tenantId);
    if (job.status === "CANCELLED") return { jobId: data.jobId, alreadyCancelled: true };
    if (job.status === "DELIVERED") throw new HttpsError("failed-precondition", "This car was already handed back. Refund from Payments if money must go back.");
    if (job.visitId) throw new HttpsError("failed-precondition", "This job is part of a visit. Cancel the service from the visit instead.");
    if (job.bookingId && (job.status === "PENDING_VEHICLE" || job.status === "STANDBY")) throw new HttpsError("failed-precondition", "The car has not started work. Cancel the booking instead; that handles any advance paid.");

    const pays = await tx.get(db.collection(COLLECTIONS.payments()).where("jobId", "==", data.jobId));
    const live = pays.docs.map((d) => d.data() as Payment).filter((p) => p.tenantId === job.tenantId);
    if (live.some((p) => p.status === "completed")) throw new HttpsError("failed-precondition", "Money was taken on this job. Refund it from Payments first, then cancel.");
    if (live.some((p) => p.status === "pending" || p.status === "processing")) throw new HttpsError("failed-precondition", "A payment is still open on this job. Settle or cancel it first.");
    const approvals = await tx.get(db.collection(COLLECTIONS.approvals()).where("jobId", "==", data.jobId).where("status", "==", "pending").limit(1));
    if (!approvals.empty) throw new HttpsError("failed-precondition", "A customer approval is still open on this job. Resolve it first.");
    const invoices = (await tx.get(db.collection(COLLECTIONS.invoices()).where("jobId", "==", data.jobId))).docs
      .filter((d) => { const i = d.data() as Invoice; return i.tenantId === job.tenantId && i.status !== "void"; });
    if (invoices.some((d) => (d.data() as Invoice).status === "paid")) throw new HttpsError("failed-precondition", "A paid bill is on this job. Refund it from Payments first, then cancel.");
    const bookingRef = job.bookingId ? db.collection(COLLECTIONS.bookings()).doc(job.bookingId) : null;
    const booking = bookingRef ? ((await tx.get(bookingRef)).data() as Booking | undefined) : undefined;

    const now = new Date().toISOString();
    const hold = job.bayId && !hasReleasedBay(job) && CAR_ON_SITE.includes(job.status) ? { heldAfterCancel: true, heldAfterCancelAt: now } : {};
    tx.update(ref, {
      status: "CANCELLED",
      statusHistory: [...job.statusHistory, { status: "CANCELLED", changedAt: now, changedBy: user.uid, notes: data.reason }],
      ...hold,
      updatedAt: now,
    });
    for (const d of invoices) {
      tx.update(d.ref, { status: "void", voidedAt: now, voidedReason: `Job cancelled: ${data.reason}`, updatedAt: now });
      writeAuditLog(tx, { action: "invoice.voided", entityType: "Invoice", entityId: d.id, user, studioId: job.studioId, before: { status: (d.data() as Invoice).status }, after: { status: "void", reason: `Job cancelled: ${data.reason}` } });
    }
    if (bookingRef && booking && booking.tenantId === job.tenantId && booking.status !== "CANCELLED" && booking.status !== "COMPLETED") {
      tx.update(bookingRef, { status: "CANCELLED", cancelledAt: now, cancelledBy: "admin", cancellationReason: data.reason, cancellationFeePaise: 0, updatedAt: now });
    }
    writeAuditLog(tx, {
      action: "job.cancelled",
      entityType: "ServiceJob",
      entityId: data.jobId,
      user,
      studioId: job.studioId,
      before: { status: job.status, paymentStatus: job.paymentStatus },
      after: { status: "CANCELLED", reason: data.reason, invoicesVoided: invoices.map((d) => d.id), bayHeldUntilCarLeaves: Boolean(hold.heldAfterCancel) },
    });
    return { jobId: data.jobId, alreadyCancelled: false, bayHeld: Boolean(hold.heldAfterCancel) };
  });
});
