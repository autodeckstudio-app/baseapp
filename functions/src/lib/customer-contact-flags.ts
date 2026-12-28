import type { Firestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";

/** Login is Gmail only, so a profile without a Gmail address needs a look. */
export function isGmail(email: string | null | undefined): boolean {
  return /^[^@\s]+@(gmail|googlemail)\.com$/i.test((email ?? "").trim());
}

/**
 * Tells the office about a profile nobody can sign in to. It never blocks sign-up and never edits the customer. Best
 * effort: a failure here must not break sign-in. Records saved twice are worked out live instead, see samePeople.
 */
export async function flagCustomerContact(db: Firestore, who: { id: string; tenantId: string; email?: string | null }): Promise<void> {
  try {
    const alerts = db.collection(COLLECTIONS.staffAlerts()), id = `customer_nogmail_${who.id}`;
    if (isGmail(who.email)) await alerts.doc(id).delete();
    else await alerts.doc(id).set({ id, kind: "customer_no_gmail", tenantId: who.tenantId, studioId: null, customerId: who.id, createdAt: new Date().toISOString() });
  } catch { /* the next sign-in or edit tries again */ }
}
