// Rule C (packages/core/src/refund-policy.ts): a refund above the second-approval threshold is
// reserved as awaiting_second_approval and is never sent to the provider until a DIFFERENT admin
// approves it here. Approve moves it to reserved and drains that one request; decline makes it
// failed and releases the payment's active-reservation guard. Every decision is audit-logged.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { canGiveSecondApproval } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { decideRefundRequestSchema } from "../../schemas/payment.js";
import { getPaymentProvider } from "../../lib/razorpay-provider.js";
import { releaseGuard, runRefundOutbox, type RefundRequest } from "../../lib/refund-outbox.js";

export const decideRefundRequest = onCall({ region: "asia-south1", secrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"], enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin", "superadmin");
  const data = validate(decideRefundRequestSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "payment.refund");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.refundRequests()).doc(data.requestId);
  const now = new Date().toISOString();
  const outcome = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const r = snap.data() as RefundRequest | undefined;
    if (!r || r.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Refund request not found.");
    if (user.claims.studioId && r.studioId && user.claims.studioId !== r.studioId) throw new HttpsError("permission-denied", "Refund request belongs to another studio.");
    if (r.status !== "awaiting_second_approval") {
      const done = r.secondApproval?.decision;
      if (done && r.secondApproval?.decidedBy === user.uid && ((done === "approved" && data.decision === "approve") || (done === "declined" && data.decision === "decline"))) return { already: true as const, paymentId: r.paymentId, studioId: r.studioId };
      throw new HttpsError("failed-precondition", "This refund is no longer waiting for a second approval.");
    }
    if (!canGiveSecondApproval(r.createdBy, user.uid)) throw new HttpsError("permission-denied", "A different admin must give the second approval.");
    const decision = data.decision === "approve" ? "approved" : "declined";
    tx.update(ref, {
      status: data.decision === "approve" ? "reserved" : "failed",
      ...(data.decision === "decline" ? { lastError: `Declined by second admin: ${data.note}` } : {}),
      secondApproval: { required: true, decidedBy: user.uid, decidedAt: now, decision, note: data.note },
      updatedAt: now,
    });
    writeAuditLog(tx, {
      action: data.decision === "approve" ? "refund.second_approval_given" : "refund.second_approval_declined",
      entityType: "RefundRequest", entityId: r.id, user, studioId: r.studioId,
      before: { status: r.status, amountPaise: r.amountPaise, requestedBy: r.createdBy },
      after: { status: data.decision === "approve" ? "reserved" : "failed", note: data.note, paymentId: r.paymentId, bookingId: r.bookingId },
    });
    return { already: false as const, paymentId: r.paymentId, studioId: r.studioId };
  });
  if (!outcome.already) {
    if (data.decision === "decline") await releaseGuard(db, outcome.paymentId, data.requestId);
    else await runRefundOutbox(db, getPaymentProvider(), { requestId: data.requestId, tenantId: user.claims.tenantId, runnerId: `second-approval:${user.uid}` });
  }
  return { requestId: data.requestId, decision: data.decision, already: outcome.already };
});
