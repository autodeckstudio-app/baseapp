// Sends the online share of an approved refund for one service of a joined booking, and keeps an eye on it until
// Razorpay says the money has gone. Sending is always an admin action: the webhook and the daily job only look.
import type { Firestore } from "firebase-admin/firestore";
import type { AuthorizedUser } from "@autodeck/auth";
import { refundStartOverdue } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { HttpsError } from "firebase-functions/v2/https";
import { assertRole } from "../middleware/auth.js";
import { readVisitBilling } from "./visit-billing.js";
import { checkVisitOnlineReturn, qualifyVisitOnlineReturn, reserveVisitOnlineReturn, type VisitRefundPort } from "./visit-online-return.js";
import type { VisitOnlineReturn } from "./visit-online-return-state.js";

export type VisitOnlineRefundResult = {
  /** Razorpay confirmed these. */ returnedPaise: number;
  /** Sent, waiting for Razorpay or the bank. */ waitingPaise: number;
  /** Razorpay said no, or it never went out: the admin can send it again. */ notSentPaise: number;
};

const systemActor = (tenantId: string) =>
  ({ uid: "system", displayName: "AutoDeck", email: null, claims: { role: "system", tenantId, studioId: null } }) as unknown as AuthorizedUser;

/** Safe to call again: a refund that was sent is only checked, never sent twice. */
export async function sendVisitOnlineReturns(db: Firestore, user: AuthorizedUser, visitId: string, jobId: string, port: VisitRefundPort): Promise<VisitOnlineRefundResult> {
  assertRole(user, "admin");
  const read = () => db.runTransaction(async (tx) => {
    const visit = (await tx.get(db.collection(COLLECTIONS.carVisits()).doc(visitId))).data();
    if (!visit || visit["tenantId"] !== user.claims.tenantId) throw new HttpsError("not-found", "Visit unavailable.");
    return (await readVisitBilling(tx, db, visitId)).returnReviews.find((r) => r.jobId === jobId);
  });
  const total: VisitOnlineRefundResult = { returnedPaise: 0, waitingPaise: 0, notSentPaise: 0 };
  const first = await read();
  if (!first || first.status === "awaiting_admin") throw new HttpsError("failed-precondition", "Approve this refund first.");
  for (const { key } of first.entries.filter((e) => e.method === "razorpay_payment_link" && e.returnPaise > 0)) {
    // Every refund changes the token, so read it fresh for each payment.
    const now = await read(), entry = now?.entries.find((e) => e.key === key);
    if (!now || !entry) continue;
    if (entry.returnedPaise > 0) { total.returnedPaise += entry.returnedPaise; continue; }
    let outcome: "returned" | "review_required" | "not_sent" = "not_sent";
    try {
      const { request } = await reserveVisitOnlineReturn(db, user, { visitId, jobId, entryKey: key, progressToken: now.progressToken, reserved: true });
      outcome = "review_required";
      outcome = (await (request.state === "reserved" ? qualifyVisitOnlineReturn : checkVisitOnlineReturn)(db, user, visitId, jobId, request.id, port)).outcome;
    } catch (error) {
      // The approval stands. The Office shows what is still to go out.
      console.error("Joined booking refund not finished", { visitId, jobId, error: error instanceof Error ? error.message : String(error) });
    }
    total[outcome === "returned" ? "returnedPaise" : outcome === "not_sent" ? "notSentPaise" : "waitingPaise"] += entry.returnPaise;
  }
  return total;
}

/** Razorpay told us about one of these refunds. The event is only a hint: the refund is read again before anything is recorded. */
export async function checkVisitRefundEvent(db: Firestore, requestId: string, port: VisitRefundPort) {
  if (!/^vor_[a-f0-9]{36}$/.test(requestId)) return { handled: true, outcome: "unknown" as const };
  const r = (await db.collection(COLLECTIONS.visitServiceOnlineReturns()).doc(requestId).get()).data() as VisitOnlineReturn | undefined;
  if (!r) return { handled: true, outcome: "unknown" as const };
  return { handled: true, ...(await checkVisitOnlineReturn(db, systemActor(r.tenantId), r.visitId, r.jobId, r.id, port)) };
}

/** Daily: look again at refunds still open, and tell the Office about one that has not gone through in time. */
export async function followUpVisitRefunds(db: Firestore, port: VisitRefundPort, nowIso: string = new Date().toISOString()) {
  const open = await db.collection(COLLECTIONS.visitServiceOnlineReturns()).where("state", "in", ["reserved", "submitting", "review_required"]).limit(200).get();
  let returned = 0, alerted = 0;
  for (const doc of open.docs) {
    const r = doc.data() as VisitOnlineReturn;
    const outcome = r.state === "reserved" ? "review_required" : await checkVisitOnlineReturn(db, systemActor(r.tenantId), r.visitId, r.jobId, r.id, port).then((x) => x.outcome, () => "review_required" as const);
    if (outcome === "returned") { returned++; continue; }
    if (!refundStartOverdue(r.createdAt, nowIso)) continue;
    const ref = db.collection(COLLECTIONS.staffAlerts()).doc(`refund_overdue_${r.id}`);
    const created = await db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).exists) return false;
      tx.create(ref, { id: ref.id, kind: "refund_overdue", tenantId: r.tenantId, studioId: r.studioId, paymentId: r.paymentId, bookingId: r.bookingId, jobId: r.jobId, refundRequestId: r.id, visitId: r.visitId, amountPaise: r.amountPaise, refundStatus: r.state, askedAt: r.createdAt, createdAt: nowIso, reason: "Refund not finished within 2 working days. Open the car's job." });
      return true;
    });
    if (created) alerted++;
  }
  return { checked: open.size, returned, alerted };
}
