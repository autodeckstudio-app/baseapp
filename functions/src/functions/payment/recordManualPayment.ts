// Studio/admin records a manual cash or direct UPI payment.
// Payment is immediately COMPLETED (no provider roundtrip needed for cash/UPI).
// Amount ALWAYS comes from job.totalAmount â client cannot set it.
//
// Keyed by jobId so the same function pays a booking-sourced job or a
// walk-in job identically â bookingId (nullable) is carried onto the
// Payment/Invoice as a cross-reference only.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { ServiceJob, Payment } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertStudio } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { recordManualPaymentSchema } from "../../schemas/payment.js";
import { prepareJobInvoice } from "../../lib/job-invoice.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

export const recordManualPayment = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);

  if (!["studio", "admin", "superadmin"].includes(user.claims.role)) {
    throw new HttpsError("permission-denied", "Studio or admin role required.");
  }

  const data = validate(recordManualPaymentSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "payment.recordManual");

  // Office policy (28 Oct 2026, explicit owner decision for UPI): same rule
  // as confirmManualPayment - a one-step record of a direct UPI payment is an
  // office-only act, because only the office can verify the money actually
  // reached the account. Staff one-step records stay cash-only. Other
  // methods are unchanged.
  if (data.method === "upi_manual" && !["admin", "superadmin"].includes(user.claims.role)) {
    throw new HttpsError(
      "permission-denied",
      "Only the office can record account payments. Staff can record cash payments.",
    );
  }

  const db = getFirestore();
  const jobRef = db.collection(COLLECTIONS.jobs()).doc(data.jobId);

  // Fast-fail pre-check (cheap, avoids starting a transaction for an
  // obviously-invalid request) â NOT the authoritative check, since
  // paymentStatus is mutable and racy across concurrent calls. See the
  // re-check inside the transaction below.
  const preCheckSnap = await jobRef.get();
  if (!preCheckSnap.exists) throw new HttpsError("not-found", "Job not found.");
  const preCheckJob = preCheckSnap.data() as ServiceJob;
  if (preCheckJob.tenantId !== user.claims.tenantId) {
    throw new HttpsError("permission-denied", "Cross-tenant access denied.");
  }
  // Phase 5B P1-14 fix â previously not checked at all here, letting a
  // studio employee at Studio A record a cash payment for a job belonging
  // to Studio B in the same tenant.
  assertStudio(user, preCheckJob.studioId, "Job");

  const now = new Date().toISOString();
  const paymentRef = db.collection(COLLECTIONS.payments()).doc();

  const result = await db.runTransaction(async (tx) => {
    // Authoritative re-read inside the transaction â two concurrent calls
    // for the same job (e.g. two staff members both tapping "Record
    // payment") must not both pass the paymentStatus check and each create
    // a separate Payment + Invoice for the same job.
    const jobSnap = await tx.get(jobRef);
    if (!jobSnap.exists) throw new HttpsError("not-found", "Job not found.");
    const job = jobSnap.data() as ServiceJob;
    if(job.visitId)throw new HttpsError('failed-precondition','Use the current itemized visit bill, not a separate job payment.');
    if((job as ServiceJob & {cashReconciliationId?:string}).cashReconciliationId)throw new HttpsError('failed-precondition','Cash reconciliation is held. Do not collect again.');
    if(job.offlineSettlement)throw new HttpsError("failed-precondition","Actual offline receipts already exist. Use the receipt balance, not a second payment.");

    if (job.tenantId !== user.claims.tenantId) {
      throw new HttpsError("permission-denied", "Cross-tenant access denied.");
    }
    assertStudio(user, job.studioId, "Job");
    if (
      job.settlementKind === "membership_covered" ||
      (job.membershipWashUsed && job.totalAmount === 0)
    )
      throw new HttpsError(
        "failed-precondition",
        "Use membership-covered settlement for a covered wash. A membership-covered payment cannot be recorded.",
      );
    if (job.paymentStatus === "paid") {
      throw new HttpsError("already-exists", "This job has already been marked as paid.");
    }
    if (job.status === "CANCELLED") {
      throw new HttpsError("failed-precondition", "Cannot record payment for a cancelled job.");
    }

    // Block if ANOTHER payment is already in flight (or completed) for this
    // job â job.paymentStatus alone is an insufficient guard, since
    // initiatePayment creates a "pending" Payment without ever touching
    // job.paymentStatus (which stays "unpaid" for the payment's entire
    // pending window). Without this check, a customer's "pay at studio"
    // request and a studio's manual cash recording could both succeed for
    // the same job, producing two Payments and two Invoices (Phase 6
    // hostile-audit finding). Mirrors the identical guard already used by
    // initiatePayment.ts and createApproval.ts.
    const inFlight = await tx.get(
      db
        .collection(COLLECTIONS.payments())
        .where("jobId", "==", data.jobId)
        .where("status", "in", ["pending", "processing", "completed"])
        .limit(1),
    );
    if (!inFlight.empty) {
      throw new HttpsError(
        "already-exists",
        "A payment already exists for this job. Confirm or check the existing payment instead of recording a new one.",
      );
    }

    // Amount ALWAYS from the job's server-computed snapshot â NEVER from client
    if(job.combinedPayment)throw new HttpsError("failed-precondition","Use actual receipts for a combined booking balance.");
    const amount = job.totalAmount;
    if (job.bookingId) {
      // Quote-on-request work needs a real price first: never record a Rs 0 payment on an unpriced quote.
      const bk = (await tx.get(db.collection(COLLECTIONS.bookings()).doc(job.bookingId))).data() as { priceOnRequest?: boolean; quoteStatus?: string } | undefined;
      if (bk?.priceOnRequest === true && (bk.quoteStatus !== "approved" || amount <= 0)) {
        throw new HttpsError("failed-precondition", "Set the price first. This work is priced by quote and has no approved price yet.");
      }
    }
    // A job with no valid amount can never be recorded as paid (nothing changes for jobs with a real amount).
    if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 0) {
      throw new HttpsError("failed-precondition", "This job has no valid amount, so a payment cannot be recorded.");
    }

    const prepared = await prepareJobInvoice(db, tx, job, paymentRef.id);
    if (prepared.existing) {
      throw new HttpsError("already-exists", "An invoice already exists for this job.");
    }
    const { invoiceRef, invoice } = prepared;
    const invoiceNumber = invoice.invoiceNumber;

    const payment: Payment = {
      id: paymentRef.id,
      tenantId: job.tenantId,
      studioId: job.studioId,
      targetType: "job",
      jobId: job.id,
      bookingId: job.bookingId,
      membershipId: null,
      customerId: job.customerId,
      amount,
      currency: job.priceBreakdown.currency,
      method: data.method,
      status: "completed",
      razorpayPaymentLinkId: null,
      razorpayPaymentId: null,
      razorpayOrderId: null,
      razorpayRefundId: null,
      refundAmount: null,
      manualReference: data.manualReference ?? null,
      recordedBy: user.uid,
      invoiceId: invoiceRef.id,
      providerEventId: null,
      completedAt: now,
      failedAt: null,
      cancelledAt: null,
      refundedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    tx.set(paymentRef, payment);
    tx.set(invoiceRef, invoice);
    tx.update(jobRef, {
      paymentStatus: "paid",
      updatedAt: now,
    });
    if (job.bookingId) {
      tx.update(db.collection(COLLECTIONS.bookings()).doc(job.bookingId), {
        paymentStatus: "paid",
        updatedAt: now,
      });
    }

    writeAuditLog(tx, {
      action: "payment.completed",
      entityType: "Payment",
      entityId: paymentRef.id,
      user,
      studioId: job.studioId,
      after: { method: data.method, amount, status: "completed", invoiceId: invoiceRef.id },
    });
    writeAuditLog(tx, {
      action: "invoice.issued",
      entityType: "Invoice",
      entityId: invoiceRef.id,
      user,
      studioId: job.studioId,
      after: { invoiceNumber, total: invoice.total, status: "issued" },
    });

    return { paymentId: paymentRef.id, invoiceId: invoiceRef.id };
  });

  return result;
});
