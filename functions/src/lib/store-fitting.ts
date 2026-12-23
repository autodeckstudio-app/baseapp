import { HttpsError } from "firebase-functions/v2/https";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { ServiceJob, StoreOrder } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

/** A fitted part cannot go back on the shelf, so it is paid for before work on the car starts (owner, 23 Dec 2026). */
export async function assertFittedPartsPaid(tx: Transaction, db: Firestore, job: ServiceJob): Promise<void> {
  const ids = job.storeOrderIds ?? [];
  if (ids.length === 0) return;
  const snaps = await tx.getAll(...ids.map((id) => db.collection(COLLECTIONS.storeOrders()).doc(id)));
  const unpaid = snaps.map((s) => s.data() as StoreOrder | undefined).filter((o) => o && o.tenantId === job.tenantId && o.fittingJobId === job.id && o.status !== "cancelled" && !o.paid);
  if (unpaid.length) throw new HttpsError("failed-precondition", `Take the payment for order ${unpaid.map((o) => o!.number).join(", ")} before fitting starts.`);
}
