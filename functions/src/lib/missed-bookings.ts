// At closing time every booking whose car did not come is cancelled, always (owner, 25 Dec 2026): also when a cancel
// asked earlier was still waiting for a payment check. Transaction reads protect arrivals, cancellations and moves,
// and restore an unused membership wash once. Nothing is owed for a missed visit: what was paid stays with the
// studio (arrival-policy.ts), what was not paid is never asked for.
import type { Firestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import { isBookingMissed, type Booking, type Payment, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import type { AuthorizedUser } from "@autodeck/auth";
import { readCancelReads, writeCancelRestores } from "./cancel-booking.js";
import { isOpenOnline, readOldIntent, settledIntent, writeClosedPayment, writeSettledIntent } from "./close-open-payments.js";
import { getPaymentProvider } from "./razorpay-provider.js";

export async function flagMissedBookings(db: Firestore, nowMs: number = Date.now(), closeLink = (id: string): Promise<unknown> => getPaymentProvider().cancelPaymentLink(id)): Promise<{ flagged: number; failed: number }> {
  const now = new Date(nowMs).toISOString();
  const snap = await db.collection(COLLECTIONS.bookings()).where("status", "in", ["PENDING", "CONFIRMED"]).get();
  let flagged = 0, failed = 0;
  for (const doc of snap.docs) {
    if (!isBookingMissed(doc.data() as Booking, nowMs)) continue;
    const links: string[] = [];
    try {
      const wrote = await db.runTransaction(async (tx) => {
        links.length = 0;
        const fresh = await tx.get(doc.ref);
        if (!fresh.exists) return false;
        const b = fresh.data() as Booking;
        if (!isBookingMissed(b, nowMs)) return false;
        const jobs = await tx.get(db.collection(COLLECTIONS.jobs()).where("bookingId", "==", doc.id));
        // STANDBY means the vehicle arrived but has not yet been admitted to a bay.
        if (jobs.docs.some((d) => d.data()["status"] !== "PENDING_VEHICLE" && d.data()["status"] !== "CANCELLED")) return false;
        const open = (await tx.get(db.collection(COLLECTIONS.payments()).where("bookingId", "==", doc.id).limit(50))).docs.map((d) => d.data() as Payment).filter(isOpenOnline);
        // Every credit the booking held (wash, member pickup, gift) goes back once; the pickup request is closed.
        const reads = await readCancelReads(tx, db, b, doc.id);
        const oldIntent = await readOldIntent(tx, db, b);
        const system = { uid: "system", email: null, displayName: "AutoDeck", claims: { tenantId: b.tenantId, role: "system", studioId: b.studioId ?? null } } as unknown as AuthorizedUser;
        const id = `auto-cancel-${doc.id}-${Date.parse(b.scheduledAt)}`;
        const auditRef = db.collection(COLLECTIONS.auditLog()).doc(id);
        const existing = await tx.get(auditRef);
        const reason = "Auto-cancelled: vehicle did not arrive by studio close.";
        tx.update(doc.ref, { ...settledIntent(b), status: "CANCELLED", cancelledAt: now, cancelledBy: "system", cancellationReason: reason, missedAt: b.missedAt ?? now, missedForScheduledAt: b.scheduledAt, updatedAt: now });
        for (const jobDoc of jobs.docs) {
          const job = jobDoc.data() as ServiceJob;
          if (job.status === "PENDING_VEHICLE") tx.update(jobDoc.ref, { status: "CANCELLED", statusHistory: [...(job.statusHistory ?? []), { status: "CANCELLED", changedAt: now, changedBy: "system", notes: reason }], updatedAt: now });
        }
        for (const p of open) { writeClosedPayment(tx, db, p, system, now); if (p.razorpayPaymentLinkId) links.push(p.razorpayPaymentLinkId); }
        writeSettledIntent(tx, oldIntent, "system", now);
        writeCancelRestores(tx, reads, b, doc.id, system, now, reason, false);
        if (!existing.exists) tx.create(auditRef, {
          id, tenantId: b.tenantId, studioId: b.studioId ?? null,
          action: "booking.cancelled", entityType: "Booking", entityId: doc.id,
          performedBy: "system", performedByRole: "system",
          before: { status: b.status }, after: { status: "CANCELLED", cancellationReason: reason },
          metadata: { scheduledAt: b.scheduledAt, autoCancelled: true }, createdAt: now,
        });
        return true;
      });
      if (!wrote) continue;
      flagged++;
    } catch (e) {
      // One booking that cannot be closed never holds back the others; the next closing time tries it again.
      failed++;
      logger.error("Missed booking could not be cancelled", { bookingId: doc.id, error: e instanceof Error ? e.message : String(e) });
      continue;
    }
    // The visit is over either way. Money that still arrives goes to the Office refund list (razorpay-webhook.ts).
    for (const link of links) {
      try { await closeLink(link); }
      catch (e) { logger.warn("Payment link of a missed booking could not be closed", { bookingId: doc.id, error: e instanceof Error ? e.message : String(e) }); }
    }
  }
  return { flagged, failed };
}
