import type { Firestore, Transaction } from "firebase-admin/firestore";
import { jobDuePaise, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

/** Everything this customer still has to pay on their visits, in paise. Pass every id their records may carry. */
export async function moneyOwedPaise(db: Firestore, tenantId: string, customerIds: string[], tx?: Transaction): Promise<number> {
  let total = 0;
  for (const id of new Set(customerIds)) {
    const q = db.collection(COLLECTIONS.jobs()).where("tenantId", "==", tenantId).where("customerId", "==", id);
    for (const d of (await (tx ? tx.get(q) : q.get())).docs) total += jobDuePaise(d.data() as ServiceJob);
  }
  return total;
}
