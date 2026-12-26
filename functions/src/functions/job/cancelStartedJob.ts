import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { AuthorizedUser } from "@autodeck/auth";
import { hasReleasedBay } from "@autodeck/core";
import type { Booking, Invoice, Payment, ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { cancelStartedJobSchema } from "../../schemas/job.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { closeOpenPayments, readOpenPayments } from "../../lib/close-open-payments.js";
import { decideCombinedReturn } from "../../lib/combined-return.js";
import { rupees } from "../../lib/money-back-notification.js";
import { preparePriceOff, priceOffRequest } from "../../lib/price-off.js";

/** Stages where the car is in the studio, so its bay stays held until staff confirm it has left. */
const CAR_ON_SITE = ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"];

/**
 * Office cancel for a job at any stage before delivery (QA 3 Dec 2026: D1, D2, D13, D27).
 * Money first: a job with a completed or open payment is refused, because the refund path is what
 * moves money and keeps Payments and Day close true. An unpaid bill on the job is voided in the same
 * write so no orphan invoice is left. Every cancel is audit-logged with its reason.
 *
 * Work that stops midway (owner, 26 Dec 2026): they pay for the work done and the product used. Paid online already, that
 * amount is kept and the rest goes back. Not paid enough yet, the price comes down to it and the car is handed over as usual.
 */
export const cancelStartedJob = onCall({ region: "asia-south1", secrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"], enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(cancelStartedJobSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.cancel");

  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  const stopped = await stopPaidWork(db, user, data);
  if (stopped) return stopped;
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

/** Money is on the job, or some is to be paid: handled here. Null when the plain cancel below is enough. */
async function stopPaidWork(db: Firestore, user: AuthorizedUser, data: { jobId: string; reason: string; payPaise?: number | undefined }) {
  const ref = db.collection(COLLECTIONS.jobs()).doc(data.jobId), job = (await ref.get()).data() as ServiceJob | undefined;
  if (!job || job.tenantId !== user.claims.tenantId || job.visitId || ["CANCELLED", "DELIVERED", "PENDING_VEHICLE", "STANDBY"].includes(job.status)) return null;
  const pay = data.payPaise ?? 0, held = job.combinedSettlement;
  const paid = !job.combinedPayment ? 0 : job.paymentStatus === "paid" ? job.totalAmount : job.paymentStatus === "partial" && held ? job.totalAmount - held.balanceDuePaise : 0;
  if (pay === 0 && paid === 0) return null;
  if (pay > job.totalAmount) throw new HttpsError("invalid-argument", `They agreed to ${rupees(job.totalAmount)}. The amount can't be more.`);
  if (!["VEHICLE_RECEIVED", "IN_PROGRESS"].includes(job.status)) throw new HttpsError("failed-precondition", "The work is finished. Change the total instead.");
  const asked = await db.collection(COLLECTIONS.approvals()).where("jobId", "==", job.id).where("status", "==", "pending").limit(1).get();
  if (!asked.empty) throw new HttpsError("failed-precondition", "A customer approval is still open on this job. Resolve it first.");

  if (job.bookingId && pay <= paid) {
    const cancel = { bookingId: job.bookingId, reason: data.reason, feeAction: pay > 0 ? "charge" as const : "waive" as const }, stop = { payPaise: pay };
    await decideCombinedReturn(db, user, { ...cancel, preview: true }, "admin", "cancellation", undefined, [], stop);
    const closed = await closeOpenPayments(await readOpenPayments(db, job.bookingId));
    const done = await decideCombinedReturn(db, user, cancel, "admin", "cancellation", undefined, closed, stop);
    return { jobId: job.id, alreadyCancelled: false, bayHeld: Boolean(job.bayId), refundPaise: Number(done["refundPaise"] ?? 0), leftPaise: 0 };
  }
  if (pay === job.totalAmount) throw new HttpsError("invalid-argument", "That is the full price. Finish the car as usual.");
  return db.runTransaction(async (tx) => {
    const fresh = (await tx.get(ref)).data() as ServiceJob, now = new Date().toISOString(), off = fresh.totalAmount - pay;
    if (fresh.updatedAt !== job.updatedAt) throw new HttpsError("aborted", "This job just changed. Look again and retry.");
    const booking = fresh.bookingId ? (await tx.get(db.collection(COLLECTIONS.bookings()).doc(fresh.bookingId))).data() as Booking | undefined : undefined;
    const row = db.collection(COLLECTIONS.approvals()).doc();
    const write = await preparePriceOff(tx, db, user, fresh, booking, priceOffRequest({ id: row.id, job: fresh, offPaise: off, name: "Work stopped early", reason: "You pay for the work done and the product used.", requestedBy: user.uid, now }), data.reason, now);
    write();
    return { jobId: fresh.id, alreadyCancelled: false, bayHeld: false, refundPaise: 0, leftPaise: pay - paid };
  });
}
