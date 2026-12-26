// Cancelling, or taking a service off, never waits for an unpaid online payment (owner, 25 Dec 2026). The link is closed first so nobody can
// start paying a cancelled visit, then the visit is cancelled at once. A payment already on its way at the bank can
// still arrive afterwards: the webhook records it on the cancelled visit and puts it in the Office refund list
// (invoiceReviewNeeded), where only the admin can send it back. That is the one case where a refund comes up.
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { logger } from "firebase-functions/v2";
import type { Booking, Payment } from "@autodeck/core";
import type { AuthorizedUser } from "@autodeck/auth";
import { COLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import { getPaymentProvider } from "./razorpay-provider.js";
import { unresolvedCancel, WAITING_CANCEL_COLLECTION } from "./waiting-cancel.js";

/** The customer has just finished paying in the checkout; the money shows within moments. */
const JUST_PAID_MS = 15 * 60_000;

export const isOpenOnline = (p: Pick<Payment, "method" | "status">): boolean =>
  p.method === "razorpay_payment_link" && (p.status === "pending" || p.status === "processing");

/** Closes each open online payment at the provider and returns their ids. Refuses only when money has just arrived or is arriving now. */
export async function closeOpenPayments(open: ReadonlyArray<Payment>, nowMs = Date.now()): Promise<string[]> {
  for (const p of open) {
    if (p.status === "processing" && nowMs - Date.parse(p.updatedAt) < JUST_PAID_MS) {
      throw new HttpsError("failed-precondition", "The customer is paying right now. Nothing is changed. Try again in a few minutes.");
    }
    if (!p.razorpayPaymentLinkId) continue; // no link was ever sent, so there is nothing to close
    let outcome: string;
    try { outcome = (await getPaymentProvider().cancelPaymentLink(p.razorpayPaymentLinkId)).outcome; }
    catch (e) { outcome = "unverified"; logger.warn("Payment link could not be closed; a late payment goes to the refund list", { paymentId: p.id, error: e instanceof Error ? e.message : String(e) }); }
    if (outcome === "already_paid") throw new HttpsError("failed-precondition", "The customer has just paid. Nothing is changed. Open the booking again to see the payment, then try again.");
    if (outcome === "in_progress") throw new HttpsError("unavailable", "The payment link is still closing. Nothing is changed. Try again in a moment.");
  }
  return open.map((p) => p.id);
}

/** Open online payments of one booking, read outside a transaction so the provider can be asked. */
export async function readOpenPayments(db: Firestore, bookingId: string): Promise<Payment[]> {
  const rows = await db.collection(COLLECTIONS.payments()).where("bookingId", "==", bookingId).limit(50).get();
  return rows.docs.map((d) => d.data() as Payment).filter(isOpenOnline);
}

/** Marks a closed payment cancelled, with its audit line. */
export function writeClosedPayment(tx: Transaction, db: Firestore, p: Payment, user: AuthorizedUser, now: string): void {
  tx.update(db.collection(COLLECTIONS.payments()).doc(p.id), { status: "cancelled", paymentUrl: null, cancelledAt: now, updatedAt: now });
  writeAuditLog(tx, { action: "payment.cancelled", entityType: "Payment", entityId: p.id, user, studioId: p.studioId ?? null, after: { status: "cancelled", via: "link_cancelled_on_booking_cancel" } });
}

/** A cancel asked before 25 Dec 2026 could be left waiting for a payment check. Read it here, end it with writeSettledIntent. */
export async function readOldIntent(tx: Transaction, db: Firestore, b: Booking): Promise<DocumentReference | null> {
  if (!unresolvedCancel(b)) return null;
  const snap = await tx.get(db.collection(WAITING_CANCEL_COLLECTION).doc(b.id));
  return snap.exists ? snap.ref : null;
}
export function settledIntent(b: Booking): Partial<Pick<Booking, "cancelIntent">> {
  return b.cancelIntent && unresolvedCancel(b) ? { cancelIntent: { state: "resolved", requestedAt: b.cancelIntent.requestedAt } } : {};
}
export function writeSettledIntent(tx: Transaction, ref: DocumentReference | null, by: string, now: string): void {
  if (!ref) return;
  tx.update(ref, { state: "resolved", resolution: "booking_cancelled", resolvedAt: now, resolvedBy: by });
  // The office no longer has anything to check on this booking.
  tx.delete(ref.firestore.collection(COLLECTIONS.staffAlerts()).doc(`waiting_cancel_${ref.id}`));
}
