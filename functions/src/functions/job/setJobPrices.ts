// Studio/admin set the price of a job's service lines directly. No customer
// approval step (owner decision, 4 Dec 2026). Allowed only while no money or
// invoice exists for the job: raising a price after payment stays blocked, the
// same rule createApproval already enforces. Prices go up or down. The catalogue
// and Sheet are never touched. Every change is audit-logged with old and new.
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
import { shouldEnforceAppCheck } from "../../lib/environment.js";

const fail = (m: string): never => { throw new HttpsError("failed-precondition", m); };
const set = (o: Record<string, unknown> | undefined, ...keys: string[]) => keys.some((k) => o?.[k] !== undefined && o[k] !== null && o[k] !== false);

export const setJobPrices = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin", "superadmin");
  const data = validate(setJobPricesSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "approval.create");

  const db = getFirestore();
  const jobRef = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(jobRef);
    if (!snap.exists) throw new HttpsError("not-found", "Job not found.");
    const job = snap.data() as ServiceJob;
    assertTenant(user, job.tenantId);
    if (user.claims.role === "studio" && user.claims.studioId !== job.studioId) throw new HttpsError("permission-denied", "Job belongs to a different studio.");
    const j = job as unknown as Record<string, unknown>;
    if (job.status === "DELIVERED" || job.status === "CANCELLED") fail(`Cannot change the price of a job that is ${job.status}.`);
    if (job.paymentStatus !== "unpaid") fail("A payment already exists for this job. Prices can only change before payment.");
    if (set(j, "invoiceId", "visitInvoiceId", "cashReconciliationId", "settlementKind", "combinedPayment", "combinedSettlement", "offlineSettlement")) fail("This job already has an invoice or payment record. Prices can only change before that.");

    const bookingRef = job.bookingId ? db.collection(COLLECTIONS.bookings()).doc(job.bookingId) : null;
    const [bookingSnap, approvalsSnap, paysJob, paysBooking, receipts, invoices] = await Promise.all([
      bookingRef ? tx.get(bookingRef) : Promise.resolve(null),
      tx.get(db.collection(COLLECTIONS.approvals()).where("jobId", "==", job.id).limit(101)),
      tx.get(db.collection(COLLECTIONS.payments()).where("jobId", "==", job.id).limit(21)),
      job.bookingId ? tx.get(db.collection(COLLECTIONS.payments()).where("bookingId", "==", job.bookingId).limit(21)) : Promise.resolve(null),
      tx.get(db.collection("offlineReceipts").where("jobId", "==", job.id).limit(1)),
      tx.get(db.collection("invoices").where("jobId", "==", job.id).limit(1)),
    ]);
    if (bookingRef && !bookingSnap?.exists) fail("Booking could not be verified.");
    const booking = bookingSnap?.data() as Record<string, unknown> | undefined;
    if (booking && (booking["tenantId"] !== job.tenantId || booking["customerId"] !== job.customerId)) fail("Booking could not be verified.");
    if (set(booking, "priceOnRequest", "requiresPriceApproval", "quoteStatus", "consultQuoteApproval", "giftId", "membershipDiscountApplied", "settlementKind", "advancePaymentId", "combinedPayment", "transportSnapshot", "visitCancellationChargeId")) fail("This booking has a customer-approved quote, advance, gift, membership or transport charge. Ask the office to review before changing the price.");
    if ([...paysJob.docs, ...(paysBooking?.docs ?? [])].some((d) => !["failed", "cancelled"].includes(String(d.data()["status"])))) fail("A payment already exists for this job. Prices can only change before payment.");
    if (!receipts.empty || !invoices.empty) fail("This job already has a receipt or invoice. Prices can only change before that.");
    const approvals = approvalsSnap.docs.map((d) => ({ ...(d.data() as ApprovalRequest), id: d.id }));
    if (approvals.some((a) => a.status === "pending")) fail("Resolve pending additional work first.");
    if (booking) {
      const bpb = booking["priceBreakdown"] as { total?: number } | undefined;
      if (bpb?.total !== job.priceBreakdown.total || booking["totalAmount"] !== job.priceBreakdown.total) fail("Booking and job price differ. Office review needed.");
    }

    let result;
    try { result = applyPriceEdit(job, approvals, data as PriceEditInput); } catch (e) { throw new HttpsError("failed-precondition", e instanceof Error ? e.message : "Price change not allowed."); }

    const now = new Date().toISOString();
    tx.update(jobRef, { priceBreakdown: result.priceBreakdown, totalAmount: result.totalAmount, additionalWorkDelta: result.additionalWorkDelta, ...(result.lines ? { lines: result.lines } : {}), updatedAt: now });
    if (bookingRef && booking) {
      const bLines = booking["lines"];
      tx.update(bookingRef, { priceBreakdown: result.priceBreakdown, totalAmount: result.priceBreakdown.total, ...(Array.isArray(bLines) && result.lines ? { lines: result.lines } : {}), updatedAt: now });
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
      metadata: { reason: data.reason, changes: result.changes },
    });
  });
  return { jobId: data.jobId };
});
