// Referral (owner, 10 Dec 2026): a customer shares a personal code; a friend's first wash booked with it is free.
// getMyReferralCode registers the code -> customer link the booking check reads. Codes are derived from the uid
// (packages/core referralCodeFor), so the app can show the code at once; the server record makes it redeemable.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { referralCodeFor, type ReferralCodeRecord } from "@autodeck/core";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { COLLECTIONS } from "@autodeck/database";

export const REFERRAL_CODES = "referralCodes";
export const REFERRAL_REDEMPTIONS = "referralRedemptions";

export const getMyReferralCode = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "customer");
  await enforceRateLimit(subjectFrom(user), "referral.read");
  const db = getFirestore();
  const customerId = await requireCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  const code = referralCodeFor(user.uid);
  const ref = db.collection(REFERRAL_CODES).doc(code);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      const r = snap.data() as ReferralCodeRecord;
      if (r.customerId !== customerId || r.tenantId !== user.claims.tenantId) throw new HttpsError("failed-precondition", "Your code is not available. Please contact the studio.");
      return;
    }
    const record: ReferralCodeRecord = { code, tenantId: user.claims.tenantId, customerId, uid: user.uid, createdAt: new Date().toISOString() };
    tx.create(ref, record);
    writeAuditLog(tx, { action: "referral.code_created", entityType: "Customer", entityId: customerId, user, studioId: null, after: { code } });
  });
  return { code };
});
