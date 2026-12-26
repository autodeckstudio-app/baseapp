// The office drops one of several bookings that were joined for the same car (owner, 25 Dec 2026: "quick to get things done").
// One step while no money is on that booking: no fee, the slot is free again, the other bookings go on. A booking with
// money on it is cancelled from the visit itself, where the return is worked out against the shared bill.
import { HttpsError } from "firebase-functions/v2/https";
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import type { Booking, Payment, ServiceJob, SharedVisit } from "@autodeck/core";
import type { AuthorizedUser } from "@autodeck/auth";
import { COLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import { heldAfterCancelFields } from "./bay-type-lock.js";
import { readCancelReads, writeCancelRestores } from "./cancel-booking.js";
import { closeOpenPayments, isOpenOnline, readOldIntent, settledIntent, writeClosedPayment, writeSettledIntent } from "./close-open-payments.js";

const NOT_STARTED = ["PENDING_VEHICLE", "STANDBY", "VEHICLE_RECEIVED"];
const stop = (message: string): never => { throw new HttpsError("failed-precondition", message); };
const HAS_MONEY = "Money is recorded on this one, so it cannot be cancelled in one tap.";

interface Scope { bookingRef: DocumentReference; booking: Booking; jobRef: DocumentReference; job: ServiceJob; visitRef: DocumentReference; visit: SharedVisit; open: Payment[] }

async function readScope(tx: Transaction, db: Firestore, user: AuthorizedUser, bookingId: string): Promise<Scope | null> {
  const bookingRef = db.collection(COLLECTIONS.bookings()).doc(bookingId);
  const booking = (await tx.get(bookingRef)).data() as Booking | undefined;
  if (!booking || booking.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Booking not found.");
  if (booking.status === "CANCELLED") return null;
  if (booking.status === "COMPLETED" || booking.status === "EXPIRED") stop("This booking is already closed.");
  const jobs = await tx.get(db.collection(COLLECTIONS.jobs()).where("bookingId", "==", bookingId).limit(2));
  const jobDoc = jobs.docs[0], job = jobDoc?.data() as ServiceJob | undefined;
  if (jobs.size !== 1 || !jobDoc || !job?.visitId) return stop("This booking changed. Refresh and try again.");
  if (!NOT_STARTED.includes(job.status)) stop("Work has already started on this one, so it cannot be cancelled here.");
  // Both records must name the same visit. If one does not, nobody guesses: the visit page is where it is put right.
  if (booking.visitId !== job.visitId) stop("This booking and its shared visit do not match. Open the visit to cancel it.");
  const visitRef = db.collection(COLLECTIONS.carVisits()).doc(job.visitId);
  const visit = (await tx.get(visitRef)).data() as SharedVisit | undefined;
  if (!visit || visit.id !== job.visitId || !visit.jobIds.includes(job.id) || (["tenantId", "studioId", "customerId", "vehicleId"] as const).some((k) => visit[k] !== job[k] || visit[k] !== booking[k])) return stop("This booking changed. Refresh and try again.");
  if (visit.activeHandoverId) stop("The car is being handed over. Finish that first.");
  if (visit.transportJobId === job.id && visit.jobIds.length > 1) {
    const others = await Promise.all(visit.jobIds.filter((id) => id !== job.id).map((id) => tx.get(db.collection(COLLECTIONS.jobs()).doc(id))));
    if (others.some((o) => o.data()?.["status"] !== "CANCELLED")) stop("Pickup or drop for the whole visit is on this booking. Cancel the other one, or change the pickup first.");
  }
  const head = (await tx.get(db.collection(COLLECTIONS.visitProviderHeads()).doc(visit.id))).data();
  if (head && head["status"] !== "settled") stop("An online payment for the whole visit is open. Wait for it to finish, then cancel.");
  const [byJob, byBooking, receipts, invoices] = await Promise.all([
    tx.get(db.collection(COLLECTIONS.payments()).where("jobId", "==", job.id).limit(20)),
    tx.get(db.collection(COLLECTIONS.payments()).where("bookingId", "==", bookingId).limit(20)),
    tx.get(db.collection(COLLECTIONS.offlineReceipts()).where("jobId", "==", job.id).limit(1)),
    tx.get(db.collection(COLLECTIONS.invoices()).where("jobId", "==", job.id).limit(1)),
  ]);
  const payments = [...new Map([...byJob.docs, ...byBooking.docs].map((d) => [d.id, d.data() as Payment])).values()];
  const open = payments.filter(isOpenOnline);
  const money = payments.some((p) => !isOpenOnline(p) && !["cancelled", "failed", "expired"].includes(p.status));
  if (money || !receipts.empty || !invoices.empty || job.offlineSettlement || job.visitInvoiceId || booking.advancePaidAt || (job.paymentStatus && job.paymentStatus !== "unpaid")) stop(HAS_MONEY);
  return { bookingRef, booking, jobRef: jobDoc.ref, job, visitRef, visit, open };
}

export async function cancelJoinedBooking(db: Firestore, user: AuthorizedUser, data: { bookingId: string; reason: string; preview?: boolean | undefined }) {
  const nothingPaid = { paidPaise: 0, policyFeePaise: 0, feePaise: 0, feeStatus: "none" as const, refundPaise: 0, method: null, joined: true };
  const first = await db.runTransaction((tx) => readScope(tx, db, user, data.bookingId), { readOnly: true });
  if (!first) return { success: true, alreadyCancelled: true };
  if (data.preview) return { preview: true, ...nothingPaid };
  // Nobody may start paying for a cancelled booking, so its open link is closed before anything is written.
  const closed = await closeOpenPayments(first.open);
  return db.runTransaction(async (tx) => {
    const s = await readScope(tx, db, user, data.bookingId);
    if (!s) return { success: true, alreadyCancelled: true };
    if (s.open.some((p) => !closed.includes(p.id))) stop("An online payment was just started on this booking. It is not cancelled. Try again.");
    const reads = await readCancelReads(tx, db, s.booking, data.bookingId);
    const oldIntent = await readOldIntent(tx, db, s.booking);
    const now = new Date().toISOString();
    for (const p of s.open) writeClosedPayment(tx, db, p, user, now);
    writeSettledIntent(tx, oldIntent, user.uid, now);
    writeCancelRestores(tx, reads, s.booking, data.bookingId, user, now, `Booking cancelled by admin: ${data.bookingId}`, true, "autodeck");
    tx.update(s.jobRef, {
      ...heldAfterCancelFields(s.job, now),
      status: "CANCELLED",
      statusHistory: [...(s.job.statusHistory ?? []), { status: "CANCELLED", changedAt: now, changedBy: user.uid, notes: data.reason }],
      updatedAt: now,
    });
    tx.update(s.bookingRef, { ...settledIntent(s.booking), status: "CANCELLED", cancelledAt: now, cancelledBy: "admin", cancellationReason: data.reason, cancellationFeePaise: 0, cancellationFeeStatus: "none", refundedPaise: 0, updatedAt: now });
    // A new revision, so a bill reviewed before this cancel can no longer be collected.
    tx.update(s.visitRef, { revision: s.visit.revision + 1, updatedAt: now, updatedBy: user.uid });
    writeAuditLog(tx, { action: "booking.cancelled", entityType: "Booking", entityId: data.bookingId, user, studioId: s.booking.studioId, before: { status: s.booking.status }, after: { status: "CANCELLED", cancellationReason: data.reason, cancellationFeePaise: 0, refundedPaise: 0, feeStatus: "none" }, metadata: { cancelledBy: "admin", visitId: s.visit.id } });
    return { success: true, ...nothingPaid };
  });
}
