import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { resolveCustomerDocId } from "../../lib/customer-identity.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { moneyOwedPaise } from "../../lib/money-owed.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

/**
 * Customer asks to delete their account. This only RECORDS the request; nothing is erased here.
 * Erasure follows the retention rules the owner decides (invoices and warranties may need to be kept).
 * Owner rule, 24 Dec 2026: an account with a bill still to pay cannot be deleted until it is paid.
 */
export const requestAccountDeletion = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "customer");
  assertTenant(user, user.claims.tenantId);
  await enforceRateLimit(subjectFrom(user), "account.deletion");
  const db = getFirestore();
  // A walk-in who later signed in keeps the record made at the counter, so its id is not the sign-in id.
  const customerId = (await resolveCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid)) ?? user.uid;
  const ref = db.collection(COLLECTIONS.accountDeletionRequests()).doc(user.uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    // Asking twice changes nothing. Someone who cancelled earlier can ask again.
    if (snap.exists && snap.get("status") !== "CANCELLED") return;
    const owed = await moneyOwedPaise(db, user.claims.tenantId, [customerId, user.uid], tx);
    if (owed > 0) throw new HttpsError("failed-precondition", `You still have ₹${(owed / 100).toLocaleString("en-IN")} to pay. You can delete your account once it is paid.`, { reason: "MONEY_OWED", duePaise: owed });
    const now = new Date();
    const plusDays = (n: number) => new Date(now.getTime() + n * 86400000).toISOString();
    // Owner rule: the customer can cancel within 7 days; personal data is erased 30 days after the request.
    tx.set(ref, { id: user.uid, tenantId: user.claims.tenantId, customerId, authUid: user.uid, status: "REQUESTED", createdAt: now.toISOString(), cancelUntil: plusDays(7), purgeAfter: plusDays(30) });
    writeAuditLog(tx, { action: "account.deletion_requested", entityType: "Customer", entityId: customerId, user, studioId: null });
  });
  return { status: "REQUESTED" };
});
