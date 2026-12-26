// At closing time, for every booking whose car did not come (owner, 25 Dec 2026; the rule is kept-visits.ts):
// - an unpaid wash or detail is cancelled, and every credit it held goes back once;
// - anything paid, and all protection, garage and modification work, stays booked without a time. Its bay is freed, it
//   asks for no payment, and it waits until the customer picks a new time or decides to cancel;
// - a second miss, or no new time within the days of its rules (60), ends it. Paid money then waits for the admin's yes.
// Transaction reads protect arrivals, cancellations and moves that happen at the same moment.
import type { DocumentReference, Firestore, QueryDocumentSnapshot, Transaction } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import { isBookingMissed, missedOutcome, orderIsHere, orderOnItsWay, needsNewTime, rulesOf, type Booking, type Payment, type Service, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import type { AuthorizedUser } from "@autodeck/auth";
import { readCancelReads, writeCancelRestores } from "./cancel-booking.js";
import { activeReservationRefsForBooking, releaseReservations } from "./bay-reservations.js";
import { isOpenOnline, readOldIntent, settledIntent, writeClosedPayment, writeSettledIntent } from "./close-open-payments.js";
import { getPaymentProvider } from "./razorpay-provider.js";
import { unresolvedCancel } from "./waiting-cancel.js";
import { bookingKinds } from "./booking-kinds.js";

/** One free new time after the first miss, within the days of the booking's own rules. */
const canStillWait = (b: Booking, nowMs: number): boolean =>
  missedOutcome({ missesBefore: b.waitingSince ? 0 : b.missCount ?? 0, waitingSinceMs: b.waitingSince ? Date.parse(b.waitingSince) : nowMs, nowMs, rules: rulesOf(b) }) === "pick_time";
/** Its closing time has passed and nothing was done about it yet, or it has waited too long for a new time. */
const toSettle = (b: Booking, nowMs: number): boolean => !orderOnItsWay(b) && (b.waitingSince ? !canStillWait(b, nowMs) : isBookingMissed(b, nowMs) || needsNewTime(b, nowMs));

export async function flagMissedBookings(db: Firestore, nowMs: number = Date.now(), closeLink = (id: string): Promise<unknown> => getPaymentProvider().cancelPaymentLink(id)): Promise<{ flagged: number; kept: number; failed: number }> {
  const now = new Date(nowMs).toISOString();
  const snap = await db.collection(COLLECTIONS.bookings()).where("status", "in", ["PENDING", "CONFIRMED"]).get();
  let flagged = 0, kept = 0, failed = 0;
  for (const doc of snap.docs) {
    if (!toSettle(doc.data() as Booking, nowMs)) continue;
    const links: string[] = [];
    let wrote: "ended" | "kept" | null;
    try {
      wrote = await db.runTransaction(async (tx) => {
        links.length = 0;
        const fresh = await tx.get(doc.ref);
        if (!fresh.exists) return null;
        const b = fresh.data() as Booking;
        if (!toSettle(b, nowMs)) return null;
        const jobs = await tx.get(db.collection(COLLECTIONS.jobs()).where("bookingId", "==", doc.id));
        // STANDBY means the vehicle arrived but has not yet been admitted to a bay.
        if (jobs.docs.some((d) => d.data()["status"] !== "PENDING_VEHICLE" && d.data()["status"] !== "CANCELLED")) return null;
        const open = (await tx.get(db.collection(COLLECTIONS.payments()).where("bookingId", "==", doc.id).limit(50))).docs.map((d) => d.data() as Payment).filter(isOpenOnline);
        const system = { uid: "system", email: null, displayName: "AutoDeck", claims: { tenantId: b.tenantId, role: "system", studioId: b.studioId ?? null } } as unknown as AuthorizedUser;
        const kinds = await bookingKinds(db, b, (ref) => tx.get(ref));
        // Someone who had already asked to cancel is not kept waiting for a new time.
        const keep = !unresolvedCancel(b) && needsNewTime({ ...b, cancelCategories: kinds }, nowMs) && canStillWait(b, nowMs);
        const write = keep ? await planKeep(tx, db, doc.ref, b, jobs.docs, system, now) : await planEnd(tx, db, doc.ref, b, jobs.docs, system, now);
        for (const p of open) { writeClosedPayment(tx, db, p, system, now); if (p.razorpayPaymentLinkId) links.push(p.razorpayPaymentLinkId); }
        write();
        return keep ? "kept" : "ended";
      });
    } catch (e) {
      // One booking that cannot be settled never holds back the others; the next closing time tries it again.
      failed++;
      logger.error("Missed booking could not be settled", { bookingId: doc.id, error: e instanceof Error ? e.message : String(e) });
      continue;
    }
    if (!wrote) continue;
    if (wrote === "kept") kept++; else flagged++;
    // Money that still arrives on a closed link is recorded and goes to the Office refund list (razorpay-webhook.ts).
    for (const link of links) {
      try { await closeLink(link); }
      catch (e) { logger.warn("Payment link of a missed booking could not be closed", { bookingId: doc.id, error: e instanceof Error ? e.message : String(e) }); }
    }
  }
  return { flagged, kept, failed };
}

type JobDocs = readonly QueryDocumentSnapshot[];
/** Both plans do every read first and give back the writes. */
async function auditOnce(tx: Transaction, db: Firestore, id: string, line: Record<string, unknown>): Promise<() => void> {
  const ref = db.collection(COLLECTIONS.auditLog()).doc(id);
  const existing = await tx.get(ref);
  return () => { if (!existing.exists) tx.create(ref, { id, ...line }); };
}

/** `asked`: the admin could not take the car on its day (askNewTime). It is not a miss of the customer. */
export async function planKeep(tx: Transaction, db: Firestore, ref: DocumentReference, b: Booking, jobs: JobDocs, by: AuthorizedUser, now: string, asked = false): Promise<() => void> {
  const reserved = b.bayReservationIds?.length ? await activeReservationRefsForBooking(tx, db, ref.id) : [];
  const audit = await auditOnce(tx, db, `${asked ? "asked" : "kept"}-${ref.id}-${Date.parse(b.scheduledAt)}`, {
    tenantId: b.tenantId, studioId: b.studioId ?? null, action: asked ? "booking.new_time_asked" : "booking.missed", entityType: "Booking", entityId: ref.id,
    performedBy: by.uid, performedByRole: asked ? by.claims.role : "system", before: { bayId: b.bayId ?? null }, after: { waitingSince: now },
    metadata: { scheduledAt: b.scheduledAt }, createdAt: now,
  });
  return () => {
    // An unanswered request for another day is over too: every free time is open to them now.
    const answered = b.rescheduleRequest?.status === "pending" ? { rescheduleRequest: { ...b.rescheduleRequest, status: "expired" as const, decidedAt: now } } : {};
    const waiting = { waitingSince: now, bayId: "", ...(reserved.length ? { bayReservationIds: [] } : {}), updatedAt: now };
    tx.update(ref, { ...waiting, ...answered, ...(asked ? { movedByUs: true } : { missCount: (b.missCount ?? 0) + 1 }) });
    for (const d of jobs) if ((d.data() as ServiceJob).status === "PENDING_VEHICLE") tx.update(d.ref, waiting);
    releaseReservations(tx, reserved, by.uid, now);
    audit();
  };
}

async function planEnd(tx: Transaction, db: Firestore, ref: DocumentReference, b: Booking, jobs: JobDocs, system: AuthorizedUser, now: string): Promise<() => void> {
  // Every credit the booking held (wash, member pickup, gift) goes back once; the pickup request is closed.
  const reads = await readCancelReads(tx, db, b, ref.id);
  const oldIntent = await readOldIntent(tx, db, b);
  const reason = orderIsHere(b) && !b.missCount ? "Ended: no time was picked." : b.waitingSince ? "Ended: no new time was picked." : "Auto-cancelled: vehicle did not arrive by studio close.";
  const audit = await auditOnce(tx, db, `auto-cancel-${ref.id}-${Date.parse(b.scheduledAt)}`, {
    tenantId: b.tenantId, studioId: b.studioId ?? null, action: "booking.cancelled", entityType: "Booking", entityId: ref.id,
    performedBy: "system", performedByRole: "system", before: { status: b.status }, after: { status: "CANCELLED", cancellationReason: reason },
    metadata: { scheduledAt: b.scheduledAt, autoCancelled: true }, createdAt: now,
  });
  return () => {
    tx.update(ref, { ...settledIntent(b), status: "CANCELLED", cancelledAt: now, cancelledBy: "system", cancellationReason: reason, missedAt: b.missedAt ?? now, missedForScheduledAt: b.scheduledAt, updatedAt: now });
    for (const d of jobs) {
      const job = d.data() as ServiceJob;
      if (job.status === "PENDING_VEHICLE") tx.update(d.ref, { status: "CANCELLED", statusHistory: [...(job.statusHistory ?? []), { status: "CANCELLED", changedAt: now, changedBy: "system", notes: reason }], updatedAt: now });
    }
    writeSettledIntent(tx, oldIntent, "system", now);
    writeCancelRestores(tx, reads, b, ref.id, system, now, reason, false, b.movedByUs ? "autodeck" : "late");
    audit();
  };
}
