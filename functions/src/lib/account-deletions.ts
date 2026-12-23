import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { moneyOwedPaise } from "./money-owed.js";
import { findCustomerForPurge, purgeCustomerData, type PurgeBucket } from "./purge-customer.js";

/**
 * Erases customers whose deletion request is past its 30 days and was not cancelled.
 * Invoices, payments, bookings, jobs and warranties are kept (8 years) and the customer record is anonymised.
 * A customer who still has a bill to pay is kept until it is paid (owner, 24 Dec 2026), then erased on the next daily run.
 * Each request is handled on its own. A failure is recorded on that request, raises one office alert,
 * and is tried again the next day; it never stops the rest and is never marked complete.
 */
export async function processDueAccountDeletions(
  deps: { db: Firestore; auth: Pick<Auth, "deleteUser">; bucket: PurgeBucket }, nowIso: string = new Date().toISOString(),
): Promise<{ completed: number; failed: number }> {
  const { db, auth, bucket } = deps;
  const outcome = { completed: 0, failed: 0 };
  const waiting = await db.collection(COLLECTIONS.accountDeletionRequests()).where("status", "==", "REQUESTED").get();
  for (const doc of waiting.docs) {
    const purgeAfter = doc.get("purgeAfter") as string | undefined;
    const tenantId = doc.get("tenantId") as string | undefined;
    if (!purgeAfter || purgeAfter > nowIso || !tenantId) continue;
    const authUid = doc.id;
    try {
      // Requests made before December 2026 saved the sign-in id as the customer id, so it is looked up here.
      const customerId = await findCustomerForPurge(db, tenantId, authUid);
      if (await moneyOwedPaise(db, tenantId, [customerId, authUid]) > 0) {
        await doc.ref.update({ waitingForPayment: true });
        continue;
      }
      const summary = await purgeCustomerData(db, bucket, { tenantId, customerId, authUid }, nowIso);
      try {
        await auth.deleteUser(authUid);
      } catch (e) {
        if ((e as { code?: string }).code !== "auth/user-not-found") throw e;
      }
      await doc.ref.update({ status: "COMPLETED", customerId, completedAt: nowIso, summary, lastError: null, waitingForPayment: false });
      outcome.completed += 1;
    } catch (e) {
      const id = `account_deletion_failed_${authUid}`;
      await doc.ref.update({ lastError: String((e as Error).message ?? e).slice(0, 300), lastErrorAt: nowIso });
      await db.collection(COLLECTIONS.staffAlerts()).doc(id).set({ id, kind: "account_deletion_failed", tenantId, studioId: null, createdAt: nowIso });
      outcome.failed += 1;
    }
  }
  return outcome;
}
