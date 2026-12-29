// Studio/admin set the price of a job's service lines directly. No customer
// approval step: edits happen when the customer asks verbally (owner
// decision, 5 Dec 2026). Every change is audit-logged, alerts all admins,
// notifies the customer of the new total, and shows in the admin Price
// changes log. Allowed while no money or invoice exists, up or down. After
// the customer has paid part of the bill as recorded receipts (offline
// cash/UPI receipts, incl. visit bills), only a RAISE is allowed and only
// while no invoice exists yet; the paid amount never changes and the
// difference is collected as the balance due through the existing final
// receipt / visit bill flow. Once an invoice is issued, prices stay frozen.
// The catalogue and Sheet are never touched.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { ServiceJob, ApprovalRequest } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { setJobPricesSchema } from "../../schemas/job-price.js";
import { applyPriceEdit, type PriceEditInput } from "../../lib/job-price-override.js";
import { closeOldRequests } from "../../lib/unfinished-payment.js";
import { assertWritesPrices } from "../../lib/roster.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

const fail = (m: string): never => { throw new HttpsError("failed-precondition", m); };
const set = (o: Record<string, unknown> | undefined, ...keys: string[]) => keys.some((k) => o?.[k] !== undefined && o[k] !== null && o[k] !== false);

export const setJobPrices = onCall({ region: "asia-south1", secrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"], enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(setJobPricesSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "approval.create");
  await assertWritesPrices(user);

  const db = getFirestore();
  const jobRef = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  if (user.claims.role === "admin") {
    const seen = (await jobRef.get()).data() as ServiceJob | undefined;
    if (seen && seen.tenantId === user.claims.tenantId && !seen.visitId && !["DELIVERED", "CANCELLED"].includes(seen.status) && seen.paymentStatus === "unpaid" && !seen.combinedPayment) await closeOldRequests(db, seen, user);
  }
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(jobRef);
    if (!snap.exists) throw new HttpsError("not-found", "Job not found.");
    const job = snap.data() as ServiceJob;
    assertTenant(user, job.tenantId);
    if (user.claims.role === "studio" && user.claims.studioId !== job.studioId) throw new HttpsError("permission-denied", "Job belongs to a different studio.");
    const j = job as unknown as Record<string, unknown>;
    if (job.status === "DELIVERED" || job.status === "CANCELLED") fail(`Cannot change the price of a job that is ${job.status}.`);
    // Phase 2 (owner decision, 4 Dec 2026): a price may still be RAISED after
    // the customer has paid part of the bill as recorded receipts, while no
    // invoice of any kind exists yet. The paid amount never changes; the
    // difference is collected as the balance due through the existing final
    // receipt / visit bill flow. Once an invoice is issued, prices are frozen.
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
      tx.get(db.collection(COLLECTIONS.offlineReceipts()).where("jobId", "==", job.id).limit(101)),
      tx.get(db.collection(COLLECTIONS.invoices()).where("jobId", "==", job.id).limit(3)),
    ]);
    if (bookingRef && !bookingSnap?.exists) fail("Booking could not be verified.");
    const booking = bookingSnap?.data() as Record<string, unknown> | undefined;
    if (booking && (booking["tenantId"] !== job.tenantId || booking["customerId"] !== job.customerId)) fail("Booking could not be verified.");
    // A quote-on-request booking only carries a real customer-facing quote
    // once the office has sent one ("quoted") or the customer approved it
    // ("approved"). "requested" and "declined" mean no live quote exists, so
    // studio staff set the price verbally (owner decision, 5 Dec 2026) and
    // the edit itself settles the quote below. Without this, a walk-in on a
    // quote-on-request service could never be priced by staff (8 Dec 2026
    // incident: Save prices failed, job total stayed 0, payment impossible).
    const quoteStatus = booking?.["quoteStatus"];
    const staffPriced = booking?.["staffPricedQuote"] !== undefined && booking?.["staffPricedQuote"] !== null && booking?.["consultQuoteApproval"] === undefined;
    if (quoteStatus === "quoted" || (quoteStatus === "approved" && !staffPriced)) fail("The customer agreed to this price, or it includes a gift, Club or pickup. Office can lower the total, or ask them for more.");
    if (set(booking, "requiresPriceApproval", "consultQuoteApproval", "giftId", "membershipDiscountApplied", "settlementKind", "advancePaymentId", "combinedPayment", "transportSnapshot", "visitCancellationChargeId")) fail("The customer agreed to this price, or it includes a gift, Club or pickup. Office can lower the total, or ask them for more.");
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

    let result;
    try { result = applyPriceEdit(job, approvals, data as PriceEditInput); } catch (e) { throw new HttpsError("failed-precondition", e instanceof Error ? e.message : "Price change not allowed."); }
    let paidPaise: number | null = null;
    if (partialPaid) {
      paidPaise = settlement!.appliedPaise!;
      if (result.totalAmount <= job.totalAmount) fail("The customer has already paid part of this bill. Only a price increase is allowed; a lower price needs an office return review.");
      if (result.totalAmount <= paidPaise) fail("The new total must be more than the amount already paid.");
    }

    const now = new Date().toISOString();
    // When the price is set on a quote-on-request booking, the edit IS the
    // quote resolution: mark the quote approved (same shape walkinVisitIntake
    // writes for quoted lines) so the job is not stuck behind the
    // quoteStatus === "approved" gates downstream (advanceJobStatus,
    // standbyBooking, recordJobPerformedWork).
    const settleQuote = booking?.["priceOnRequest"] === true;
    tx.update(jobRef, { priceBreakdown: result.priceBreakdown, totalAmount: result.totalAmount, additionalWorkDelta: result.additionalWorkDelta, ...(result.lines ? { lines: result.lines } : {}), updatedAt: now });
    if (bookingRef && booking) {
      const bLines = booking["lines"];
      tx.update(bookingRef, { priceBreakdown: result.priceBreakdown, totalAmount: result.priceBreakdown.total, ...(Array.isArray(bLines) && result.lines ? { lines: result.lines } : {}), ...(settleQuote ? { quoteStatus: "approved", quoteRespondedAt: now, staffPricedQuote: { by: user.uid, at: now } } : {}), updatedAt: now });
    }
    for (const a of result.approvals) tx.update(db.collection(COLLECTIONS.approvals()).doc(a.id), { unitPrice: a.unitPrice, priceImpact: a.priceImpact, newTotal: a.newTotal });
    writeAuditLog(tx, {
      action: "job.price_overridden",
      entityType: "ServiceJob",
      entityId: job.id,
      user,
      studioId: job.studioId,
      before: { totalAmount: job.totalAmount },
      after: { totalAmount: result.totalAmount },
      metadata: { ...(data.reason ? { reason: data.reason } : {}), changes: result.changes, mode: partialPaid ? "raise_after_partial_payment" : "before_payment", ...(paidPaise !== null ? { paidPaise, balanceDuePaise: result.totalAmount - paidPaise } : {}) },
    });
  });
  return { jobId: data.jobId };
});
