// Office replies to a customer's visit review. The reply sits on the review (the customer sees it on the visit)
// and the audit entry tells the customer through onAuditLogCreated.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { replyToReviewSchema } from "../../schemas/review.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

export const replyToReview = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin", "superadmin");
  const data = validate(replyToReviewSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "review.reply");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.reviews()).doc(data.reviewId);
  await db.runTransaction(async (tx) => {
    const r = (await tx.get(ref)).data();
    if (!r) throw new HttpsError("not-found", "Review not found.");
    assertTenant(user, r["tenantId"] as string);
    const before = (r["officeReply"] as { text?: string } | undefined)?.text ?? null;
    const now = new Date().toISOString();
    tx.update(ref, { officeReply: { text: data.text, at: now, by: user.uid } });
    writeAuditLog(tx, {
      action: "review.replied",
      entityType: "Review",
      entityId: data.reviewId,
      user,
      studioId: (r["studioId"] as string | undefined) ?? user.claims.studioId ?? "",
      before: { reply: before },
      after: { customerId: r["customerId"] ?? null, bookingId: r["bookingId"] ?? null, jobId: r["jobId"] ?? null },
      metadata: { text: data.text },
    });
  });
  return { ok: true };
});
