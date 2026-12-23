import type { Firestore } from "firebase-admin/firestore";
import type { AuthorizedUser } from "@autodeck/auth";
import { STORE_UNCOLLECTED_DAYS, storeAutoCancelAt, type StoreOrder } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import { StockBook } from "./store-stock.js";

/**
 * Cancel unpaid orders nobody collected within 7 days of being ready and free their stock (owner, 23 Dec 2026).
 * The audit entry sends the customer's message. Runs inside an existing daily job: a new schedule would be a billed resource.
 */
export async function cancelUncollectedStoreOrders(db: Firestore, nowMs: number = Date.now()): Promise<number> {
  const due = (o: StoreOrder) => { const at = storeAutoCancelAt(o); return at !== null && Date.parse(at) <= nowMs; };
  const snap = await db.collection(COLLECTIONS.storeOrders()).where("status", "==", "ready").limit(500).get();
  let cancelled = 0;
  for (const doc of snap.docs.filter((d) => due(d.data() as StoreOrder))) {
    const done = await db.runTransaction(async (tx) => {
      const o = (await tx.get(doc.ref)).data() as StoreOrder | undefined;
      if (!o || !due(o)) return false;
      const stock = await StockBook.read(tx, db, o.tenantId, o.lines);
      const now = new Date(nowMs).toISOString();
      const user = { uid: "system", displayName: "AutoDeck", email: null, claims: { role: "system", tenantId: o.tenantId, studioId: null } } as unknown as AuthorizedUser;
      for (const l of o.lines) stock.release(l, l.quantity);
      stock.write(tx, db, { orderId: o.id, note: o.number, uid: user.uid, now });
      tx.update(doc.ref, { status: "cancelled", history: [...o.history, { status: "cancelled", at: now }], updatedAt: now });
      writeAuditLog(tx, {
        action: "store.order_updated", entityType: "StoreOrder", entityId: o.id, user, studioId: o.studioId, before: { status: o.status, paid: false }, after: { status: "cancelled", paid: false },
        metadata: { number: o.number, customerId: o.customerId, reason: `It was not collected in ${STORE_UNCOLLECTED_DAYS} days.` },
      });
      return true;
    });
    if (done) cancelled++;
  }
  return cancelled;
}
