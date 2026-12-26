import { FieldValue, type DocumentReference, type Firestore, type Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { washThatCounts, type CountedWash, type Membership, type MembershipPlan, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

export const COUNTED_WASH_OVER = "Today's wash can no longer count towards a plan. Look at the price once more.";
export const COUNTED_WASH_REFUND = "This wash is part of a Club plan. Refund the plan first, then the wash.";

/**
 * Reads the finished wash inside the purchase transaction and works the price out again. The marker on the visit is
 * written in the same transaction, so two purchases can never use one wash. Call before the first write.
 */
export async function readCountedWash(
  tx: Transaction, db: Firestore,
  i: { ask: { jobId: string; toPayPaise: number } | null | undefined; plan: MembershipPlan; tenantId: string; customerId: string; endsWithDay: boolean; now: Date },
): Promise<{ ref: DocumentReference; wash: CountedWash; toPayPaise: number } | null> {
  if (!i.ask) return null;
  const ref = db.collection(COLLECTIONS.jobs()).doc(i.ask.jobId);
  const job = (await tx.get(ref)).data() as ServiceJob | undefined;
  if (!job || job.tenantId !== i.tenantId || job.customerId !== i.customerId) throw new HttpsError("not-found", "That visit was not found.");
  const counts = washThatCounts({ ...job, id: ref.id }, i.plan, i.now);
  if (!counts || counts.toPayPaise !== i.ask.toPayPaise) throw new HttpsError("failed-precondition", COUNTED_WASH_OVER);
  // Money already going back for this visit: it was not a paid wash after all.
  const payments = await tx.get(db.collection(COLLECTIONS.payments()).where("jobId", "==", ref.id).limit(20));
  for (const p of payments.docs) {
    const refund = await tx.get(db.collection(COLLECTIONS.refundRequests()).doc(`active_${p.id}`));
    if (refund.exists || p.data()["status"] === "refunded" || p.data()["externalReturnRecordId"]) throw new HttpsError("failed-precondition", COUNTED_WASH_OVER);
  }
  return { ref, wash: { jobId: ref.id, paise: counts.paise, day: counts.day, endsWithDay: i.endsWithDay }, toPayPaise: counts.toPayPaise };
}

/** A plan that ended before it was ever paid gives its wash back, so it can still count today. */
export function releaseCountedWash(w: { update(ref: DocumentReference, data: Record<string, unknown>): unknown }, db: Firestore, m: Pick<Membership, "countedWash" | "activatedAt">): void {
  if (m.countedWash && !m.activatedAt) w.update(db.collection(COLLECTIONS.jobs()).doc(m.countedWash.jobId), { clubCountedOn: FieldValue.delete() });
}

/** Why this visit's money cannot go back on its own, or null: the wash is the first wash of a plan that is still alive. */
export async function countedWashHold(tx: Transaction, db: Firestore, job: Pick<ServiceJob, "clubCountedOn"> | undefined): Promise<string | null> {
  if (!job?.clubCountedOn) return null;
  const plan = (await tx.get(db.collection(COLLECTIONS.memberships()).doc(job.clubCountedOn))).data() as Membership | undefined;
  return plan && plan.status !== "cancelled" ? COUNTED_WASH_REFUND : null;
}
