// Daily refund guardrails (refund design doc section 4), run by the existing daily job
// expireStaleApprovalsScheduled so no new Cloud Scheduler job (a billed resource) is added.
//  1. Rule D: a refund not started within 2 working days of being asked for raises a staff alert.
//  2. Books check: for online payments, the refunded amount on the payment must equal the sum of
//     its refund ledger rows (paymentRefunds), which every provider-confirmed refund writes.
//     A difference raises a staff alert. Read-only against money: it never moves or edits money.
// Alerts are idempotent (fixed ids) and appear in Admin with the other payment alerts.
import type { Firestore } from "firebase-admin/firestore";
import { refundStartOverdue } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

/** Not yet started at the provider: these are the states rule D watches. */
export const NOT_STARTED_REFUND_STATUSES = ["awaiting_second_approval", "reserved", "failed", "ambiguous"] as const;

export async function alertOverdueRefunds(db: Firestore, nowIso: string = new Date().toISOString()): Promise<{ checked: number; alerted: number }> {
  const snap = await db.collection(COLLECTIONS.refundRequests()).where("status", "in", [...NOT_STARTED_REFUND_STATUSES]).limit(300).get();
  let alerted = 0;
  for (const doc of snap.docs) {
    if (!doc.id.startsWith("rr_")) continue;
    const r = doc.data() as { tenantId?: string; studioId?: string | null; paymentId?: string; bookingId?: string | null; amountPaise?: number; status?: string; createdAt?: string };
    if (!r.createdAt || !r.tenantId || !refundStartOverdue(r.createdAt, nowIso)) continue;
    const ref = db.collection(COLLECTIONS.staffAlerts()).doc(`refund_overdue_${doc.id}`);
    const created = await db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).exists) return false;
      tx.create(ref, { id: ref.id, kind: "refund_overdue", tenantId: r.tenantId, studioId: r.studioId ?? null, paymentId: r.paymentId ?? null, bookingId: r.bookingId ?? null, refundRequestId: doc.id, amountPaise: r.amountPaise ?? null, refundStatus: r.status ?? null, askedAt: r.createdAt, createdAt: nowIso, reason: "Refund not started within 2 working days. Open Payments, Refunds." });
      return true;
    });
    if (created) alerted++;
  }
  return { checked: snap.size, alerted };
}

export async function alertRefundBookMismatches(db: Firestore, nowIso: string = new Date().toISOString()): Promise<{ checked: number; alerted: number }> {
  const pays = await db.collection(COLLECTIONS.payments()).where("refundAmount", ">", 0).limit(300).get();
  let checked = 0, alerted = 0;
  for (const doc of pays.docs) {
    const p = doc.data() as { tenantId?: string; studioId?: string | null; method?: string; refundAmount?: number };
    if (p.method !== "razorpay_payment_link" || !p.tenantId) continue;
    checked++;
    const ledger = await db.collection(COLLECTIONS.paymentRefunds()).where("paymentId", "==", doc.id).limit(50).get();
    const ledgerPaise = ledger.docs.reduce((sum, d) => sum + (Number.isInteger(d.data()["amountPaise"]) ? (d.data()["amountPaise"] as number) : 0), 0);
    if (ledgerPaise === p.refundAmount) continue;
    const ref = db.collection(COLLECTIONS.staffAlerts()).doc(`refund_books_${doc.id}_${p.refundAmount}_${ledgerPaise}`);
    const created = await db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).exists) return false;
      tx.create(ref, { id: ref.id, kind: "refund_books_mismatch", tenantId: p.tenantId, studioId: p.studioId ?? null, paymentId: doc.id, paymentRefundPaise: p.refundAmount ?? null, ledgerRefundPaise: ledgerPaise, createdAt: nowIso, reason: "Refunded amount on the payment does not match its refund records. Check with Razorpay before any new refund." });
      return true;
    });
    if (created) alerted++;
  }
  return { checked, alerted };
}
