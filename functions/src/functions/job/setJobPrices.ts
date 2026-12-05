// Studio managers/admin set the price of a job's service lines directly.
// Guardrails (owner decision, 5 Dec 2026):
// - WHO: admin (office) always; studio staff only when the roster marks them
//   a manager (studioManager claim). The audit log records every change.
// - BEFORE ANY PAYMENT: prices move up or down. Editing the price of an
//   extra the customer already approved RESETS that extra to pending
//   re-approval at the new price - the customer approved a price, not a
//   blank cheque. Its amount leaves the job total until they say yes again.
// - AFTER A PARTIAL RECEIPT PAYMENT: only a RAISE, and never applied
//   directly. The customer gets a price-raise approval in the app and the
//   new total applies only when they accept it (respondToApproval). The
//   paid amount never changes; the difference is collected as the balance
//   due through the existing final receipt / visit bill flow.
// Once an invoice is issued, prices stay frozen. The catalogue and Sheet are
// never touched. Every change is audit-logged with old and new.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { ServiceJob, ApprovalRequest } from "@autodeck/core";
import { APPROVAL_EXPIRY_HOURS } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { setJobPricesSchema } from "../../schemas/job-price.js";
import { applyPriceEdit, type PriceEditInput } from "../../lib/job-price-override.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

const fail = (m: string): never => { throw new HttpsError("failed-precondition", m); };
const set = (o: Record<string, unknown> | undefined, ...keys: string[]) => keys.some((k) => o?.[k] !== undefined && o[k] !== null && o[k] !== false);

export const PRICE_RAISE_SERVICE_ID = "PRICE_RAISE";

export const setJobPrices = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin", "superadmin");
  // Manager gate: studio staff may edit prices only when the roster flags
  // them as a manager. Admin/superadmin (office) always may.
  if (user.claims.role === "studio" && user.claims.studioManager !== true) {
    throw new HttpsError("permission-denied", "Only a studio manager or the office can change prices.");
  }
  const data = validate(setJobPricesSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "approval.create");

  const db = getFirestore();
  const jobRef = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  let awaitingCustomer = false;
  let raiseApprovalId: string | null = null;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(jobRef);
    if (!snap.exists) throw new HttpsError("not-found", "Job not found.");
    const job = snap.data() as ServiceJob;
    assertTenant(user, job.tenantId);
    if (user.claims.role === "studio" && user.claims.studioId !== job.studioId) throw new HttpsError("permission-denied", "Job belongs to a different studio.");
    const j = job as unknown as Record<string, unknown>;
    if (job.status === "DELIVERED" || job.status === "CANCELLED") fail(`Cannot change the price of a job that is ${job.status}.`);
    const settlement = j["offlineSettlement"] as { appliedPaise?: number; officeReturnDuePaise?: number; receiptCount?: number } | undefined;
    const partialPaid = job.paymentStatus === "partial" && typeof settlement?.appliedPaise === "number" && settlement.appliedPaise > 0;
    if (job.paymentStatus !== "unpaid" && !partialPaid) fail("A payment already exists for this job. Prices can only change before payment.");
    if (set(j, "invoiceId", "visitInvoiceId", "cashReconciliationId", "settlementKind", "combinedPayment", "combinedSettlement")) fail("This job already has an invoice or payment record. Prices can only change before that.");
    if (!partialPaid && set(j, "offlineSettlement")) fail("This job already has an invoice or payment record. Prices can only change before that.");

    const bookingRef = job.bookingId ? db.collection(COLLECTIONS.bookings()).doc(job.bookingId) : null;
    const [bookingSnap, approvalsSnap, paysJob, paysBooking, receipts, invoices] = await Promise.all([
      bookingRef ? tx.get(bookingRef) : Promise.resolve(null),
      tx.get(db.collection(COLLECTIONS.approvals()).where("jobId", "==", job.id).limit(101)),
      tx.get(db.collection(COLLECTIONS.payments()).where("jobId", "==", job.id).limit(21)),
      job.bookingId ? tx.get(db.collection(COLLECTIONS.payments()).where("bookingId", "==", job.bookingId).limit(21)) : Promise.resolve(null),
      tx.get(db.collection("offlineReceipts").where("jobId", "==", job.id).limit(101)),
      tx.get(db.collection("invoices").where("jobId", "==", job.id).limit(3)),
    ]);
    if (bookingRef && !bookingSnap?.exists) fail("Booking could not be verified.");
    const booking = bookingSnap?.data() as Record<string, unknown> | undefined;
    if (booking && (booking["tenantId"] !== job.tenantId || booking["customerId"] !== job.customerId)) fail("Booking could not be verified.");
    if (set(booking, "priceOnRequest", "requiresPriceApproval", "quoteStatus", "consultQuoteApproval", "giftId", "membershipDiscountApplied", "settlementKind", "advancePaymentId", "combinedPayment", "transportSnapshot", "visitCancellationChargeId")) fail("This booking has a customer-approved quote, advance, gift, membership or transport charge. Ask the office to review before changing the price.");
    if ([...paysJob.docs, ...(paysBooking?.docs ?? [])].some((d) => !["failed", "cancelled"].includes(String(d.data()["status"])))) fail("A payment already exists for this job. Prices can only change before payment.");
    if (!invoices.empty) fail("This job already has an invoice. Prices can only change before that.");
    if (partialPaid) {
      // The recorded receipts are the money the customer actually paid. They
      // must reconcile exactly with the job's receipt settlement, with no
      // money owed back to the office, before any price may move.
      if (receipts.size > 100 || receipts.size !== settlement!.receiptCount) fail("Receipt history needs office review.");
      let applied = 0, excess = 0;
      for (const r of receipts.docs) {
        const v = r.data();
        if (v["tenantId"] !== job.tenantId || v["studioId"] !== job.studioId || v["customerId"] !== job.customerId || v["bookingId"] !== job.bookingId) fail("Receipt history needs office review.");
        if (!Number.isSafeInteger(v["appliedPaise"]) || !Number.isSafeInteger(v["officeReturnDuePaise"])) fail("Receipt history needs office review.");
        applied += v["appliedPaise"]; excess += v["officeReturnDuePaise"];
      }
      if (applied !== settlement!.appliedPaise || excess !== 0 || settlement!.officeReturnDuePaise !== 0) fail("Receipt balance needs office review.");
    } else if (!receipts.empty) fail("This job already has a receipt. Prices can only change before that.");
    const approvals = approvalsSnap.docs.map((d) => ({ ...(d.data() as ApprovalRequest), id: d.id }));
    if (approvals.some((a) => a.status === "pending")) fail("Resolve pending additional work first.");
    if (booking) {
      const bpb = booking["priceBreakdown"] as { total?: number } | undefined;
      if (bpb?.total !== job.priceBreakdown.total || booking["totalAmount"] !== job.priceBreakdown.total) fail("Booking and job price differ. Office review needed.");
    }

    if (partialPaid) {
      // A raise after the customer has paid part of the bill is never
      // applied by staff alone: the customer acknowledges the new total in
      // the app first. Approved extras cannot be re-priced here at all -
      // their re-approval cannot happen once receipts exist, so that change
      // needs the office.
      if (data.extras && data.extras.length > 0) fail("Added services the customer already approved cannot be re-priced after payment. Ask the office to review.");
      const result = (() => { try { return applyPriceEdit(job, approvals, { mainPaise: data.mainPaise, addOns: data.addOns } as PriceEditInput); } catch (e) { throw new HttpsError("failed-precondition", e instanceof Error ? e.message : "Price change not allowed."); } })();
      const paidPaise = settlement!.appliedPaise!;
      if (result.totalAmount <= job.totalAmount) fail("The customer has already paid part of this bill. Only a price increase is allowed; a lower price needs an office return review.");
      if (result.totalAmount <= paidPaise) fail("The new total must be more than the amount already paid.");

      const now = new Date().toISOString();
      const approvalRef = db.collection(COLLECTIONS.approvals()).doc();
      const raise: ApprovalRequest = {
        id: approvalRef.id,
        tenantId: job.tenantId,
        studioId: job.studioId,
        jobId: job.id,
        bookingId: job.bookingId,
        customerId: job.customerId,
        vehicleId: job.vehicleId,
        requestedBy: user.uid,
        reason: data.reason,
        serviceId: PRICE_RAISE_SERVICE_ID,
        serviceName: "Price update",
        quantity: 1,
        unitPrice: result.totalAmount - job.totalAmount,
        priceImpact: result.totalAmount - job.totalAmount,
        timeImpactMinutes: 0,
        originalAmount: job.totalAmount,
        newTotal: result.totalAmount,
        photos: [],
        status: "pending",
        respondedAt: null,
        respondedBy: null,
        expiresAt: new Date(Date.now() + APPROVAL_EXPIRY_HOURS * 3600000).toISOString(),
        createdAt: now,
        kind: "price_raise",
        priceEdit: { ...(data.mainPaise !== undefined ? { mainPaise: data.mainPaise } : {}), ...(data.addOns?.length ? { addOns: data.addOns } : {}) },
      };
      tx.create(approvalRef, raise);
      writeAuditLog(tx, {
        action: "approval.created",
        entityType: "ApprovalRequest",
        entityId: approvalRef.id,
        user,
        studioId: job.studioId,
        after: { status: "pending", kind: "price_raise", jobTotalAmount: job.totalAmount, newTotal: result.totalAmount },
        metadata: { reason: data.reason, changes: result.changes, mode: "raise_after_partial_payment", paidPaise, balanceDuePaise: result.totalAmount - paidPaise },
      });
      awaitingCustomer = true;
      raiseApprovalId = approvalRef.id;
      return;
    }

    let result;
    try { result = applyPriceEdit(job, approvals, data as PriceEditInput); } catch (e) { throw new HttpsError("failed-precondition", e instanceof Error ? e.message : "Price change not allowed."); }

    const now = new Date().toISOString();
    tx.update(jobRef, { priceBreakdown: result.priceBreakdown, totalAmount: result.totalAmount, additionalWorkDelta: result.additionalWorkDelta, ...(result.lines ? { lines: result.lines } : {}), updatedAt: now });
    if (bookingRef && booking) {
      const bLines = booking["lines"];
      tx.update(bookingRef, { priceBreakdown: result.priceBreakdown, totalAmount: result.priceBreakdown.total, ...(Array.isArray(bLines) && result.lines ? { lines: result.lines } : {}), updatedAt: now });
    }
    // Re-priced approved extras go back to the customer for re-approval at
    // the new price. Their amount is already out of the job total (above);
    // respondToApproval adds it back when the customer says yes.
    for (const a of result.resetApprovals) {
      tx.update(db.collection(COLLECTIONS.approvals()).doc(a.id), {
        status: "pending",
        unitPrice: a.unitPrice,
        priceImpact: a.priceImpact,
        originalAmount: a.originalAmount,
        newTotal: a.newTotal,
        respondedAt: null,
        respondedBy: null,
        expiresAt: new Date(Date.now() + APPROVAL_EXPIRY_HOURS * 3600000).toISOString(),
      });
      writeAuditLog(tx, {
        action: "approval.created",
        entityType: "ApprovalRequest",
        entityId: a.id,
        user,
        studioId: job.studioId,
        before: { status: "approved", unitPrice: a.previousUnitPrice },
        after: { status: "pending", unitPrice: a.unitPrice, priceImpact: a.priceImpact, newTotal: a.newTotal },
        metadata: { reapproval: true, reason: data.reason },
      });
    }
    writeAuditLog(tx, {
      action: "job.price_overridden",
      entityType: "ServiceJob",
      entityId: job.id,
      user,
      studioId: job.studioId,
      before: { totalAmount: job.totalAmount },
      after: { totalAmount: result.totalAmount },
      metadata: {
        reason: data.reason,
        changes: result.changes,
        mode: "before_payment",
        ...(result.resetApprovals.length ? { resetApprovalIds: result.resetApprovals.map((a) => a.id) } : {}),
      },
    });
  });
  return { jobId: data.jobId, ...(awaitingCustomer ? { awaitingCustomer: true, approvalId: raiseApprovalId } : {}) };
});
