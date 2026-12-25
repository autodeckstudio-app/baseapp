// A cancel asked before 25 Dec 2026 could be left waiting for a payment check. The app makes no new ones; the ones
// already stored must still end properly, so tests write one the way the earlier version did.
import { getFirestore } from "firebase-admin/firestore";

export async function leaveOldWaitingCancel(bookingId: string, paymentId = bookingId, version?: 2): Promise<void> {
  const db = getFirestore();
  const b = (await db.collection("bookings").doc(bookingId).get()).data()!, p = (await db.collection("payments").doc(paymentId).get()).data()!;
  const requestedAt = new Date().toISOString();
  await db.collection("bookingCancelIntents").doc(bookingId).set({
    ...(version ? { version, providerPaymentLinkId: p["razorpayPaymentLinkId"] } : {}),
    bookingId, tenantId: b["tenantId"], studioId: b["studioId"], customerId: b["customerId"], jobId: p["jobId"] ?? null, paymentId,
    state: "waiting", requestedAt, requestedBy: b["customerId"], reason: "asked before the change", reviewAt: b["holdExpiresAt"] ?? requestedAt,
  });
  await db.collection("bookings").doc(bookingId).update({ cancelIntent: { state: "waiting", requestedAt } });
}
