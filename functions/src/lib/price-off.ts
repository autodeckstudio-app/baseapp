// Take money off a visit's price, also after the customer paid online: the car is smaller than booked, or the admin gives a
// better price. What is left to pay goes down first. When it was all paid, the difference goes back the way it was paid,
// after the admin's yes (the same refund list as a service taken off). The booked price never changes: the amount off is a
// line of its own, below zero, so every later sum still adds up.
import { HttpsError } from "firebase-functions/v2/https";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { AuthorizedUser } from "@autodeck/auth";
import { PRICE_CHANGE_ID, jobDuePaise, splitRemovalRefund, type ApprovalRequest, type Booking, type Invoice, type Payment, type ServiceJob, type ServiceRemoval } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import { readCombinedFunding } from "./combined-return.js";
import { readConsultPaymentBinding } from "./consult-payment.js";
import { isOpenBill, prepareJobInvoice } from "./job-invoice.js";
import { rupees } from "./money-back-notification.js";

const fail = (message: string): never => { throw new HttpsError("failed-precondition", message); };
export interface PriceOffDone { offPaise: number; refundPaise: number; removalId?: string }

/** The line the customer sees for a lower price. Nothing is asked: it is saved as agreed. */
export const priceOffRequest = (i: { id: string; job: ServiceJob; offPaise: number; name: string; reason: string; requestedBy: string; now: string }): ApprovalRequest => ({
  id: i.id, tenantId: i.job.tenantId, studioId: i.job.studioId, jobId: i.job.id, bookingId: i.job.bookingId, customerId: i.job.customerId, vehicleId: i.job.vehicleId,
  requestedBy: i.requestedBy, reason: i.reason, serviceId: PRICE_CHANGE_ID, serviceName: i.name, quantity: 1, unitPrice: -i.offPaise, priceImpact: -i.offPaise, timeImpactMinutes: 0,
  originalAmount: i.job.totalAmount, newTotal: i.job.totalAmount - i.offPaise, photos: [], status: "approved", respondedAt: i.now, respondedBy: i.requestedBy, expiresAt: i.now, createdAt: i.now,
});

/** Every read, then a function that writes. Call it after every other read of the transaction. `made` is the request record this price belongs to; it is saved as agreed. */
export async function preparePriceOff(tx: Transaction, db: Firestore, user: AuthorizedUser, job: ServiceJob, booking: Booking | undefined, made: ApprovalRequest, reason: string, now: string): Promise<() => PriceOffDone> {
  const off = -made.priceImpact, total = job.totalAmount - off;
  if (!Number.isSafeInteger(off) || off <= 0) fail("Enter a lower price.");
  if (total < 100) fail("The total must stay at ₹1 or more.");
  if (job.visitId) fail("This car is on a shared visit. Change the price on the visit's bill.");
  // A car that went home without paying can still get a better price; one that paid gets money back from the payment.
  if (job.status === "CANCELLED" || (job.status === "DELIVERED" && job.paymentStatus === "paid")) fail("This visit is over. Give money back from the payment.");
  const payments = db.collection(COLLECTIONS.payments());
  const [byJob, byBooking] = await Promise.all([tx.get(payments.where("jobId", "==", job.id).limit(21)), job.bookingId ? tx.get(payments.where("bookingId", "==", job.bookingId).limit(21)) : null]);
  const rows = [...byJob.docs, ...(byBooking?.docs ?? [])].map((d) => d.data() as Payment);
  if (rows.some((p) => p.status === "pending" || p.status === "processing")) fail("A payment is open for this car. Finish or cancel it first.");
  if (job.offlineSettlement && total <= (job.offlineSettlement.appliedPaise ?? 0)) fail("They paid this at the desk already. Give the money back from the payment.");
  // A price the customer agreed to by quote is checked again at every payment, so the amount off is kept beside it.
  const agreed = await readConsultPaymentBinding(db, tx, job, booking as unknown as Record<string, unknown> | undefined);
  const left = job.combinedSettlement && job.paymentStatus === "partial" ? job.combinedSettlement.balanceDuePaise : null;
  if (left !== null && off >= left) fail(`Take off less than ${rupees(left)}. That is what is left to pay.`);

  const bills = await tx.get(db.collection(COLLECTIONS.invoices()).where("jobId", "==", job.id).where("tenantId", "==", job.tenantId));
  const live = bills.docs.find((d) => (d.data() as Invoice).status !== "void");
  // A car that went home without paying has its bill: the old one is cancelled and a new one carries the new price.
  const replaced = live && job.paymentStatus !== "paid" && isOpenBill(live.data() as Invoice, job) ? live : null;
  if (live && !replaced && job.paymentStatus !== "paid") fail("This work has a numbered bill already. Cancel that bill first, then change the price.");
  let entries: ServiceRemoval["entries"] = [], bill: { ref: FirebaseFirestore.DocumentReference; data: Invoice } | null = null;
  if (job.paymentStatus === "paid") {
    if (!booking?.combinedPayment) return fail("They paid this at the desk already. Give the money back from the payment.");
    const { funding } = await readCombinedFunding(db, tx, booking, true, true);
    if (!funding.length || funding.some((f) => f.method !== "razorpay_payment_link")) fail("They paid this at the desk already. Give the money back from the payment.");
    try { entries = splitRemovalRefund(funding.map((f) => ({ paymentId: f.key, keptPaise: f.capturedPaise, advance: f.advance })), off); } catch { return fail("That is more than they paid."); }
    if (live) bill = { ref: live.ref, data: live.data() as Invoice };
  } else if (left === null && rows.some((p) => p.status === "completed") && !job.offlineSettlement) fail("They paid part of this already. Finish that payment first.");

  // Last of the reads, because it takes the next bill number.
  const next = replaced ? await prepareJobInvoice(db, tx, job, null, undefined, { leftToPayPaise: jobDuePaise(job) - off, instead: { ...made, status: "approved" } }) : null;

  return () => {
    if (replaced && next && !next.existing) {
      const old = replaced.data() as Invoice, invoice: Invoice = { ...next.invoice, ...(old.pastService ? { pastService: true, issuedAt: old.issuedAt } : {}) };
      tx.update(replaced.ref, { status: "void", voidedAt: now, voidedReason: "The price changed", updatedAt: now });
      tx.set(next.invoiceRef, invoice);
      writeAuditLog(tx, { action: "invoice.voided", entityType: "Invoice", entityId: old.id, user, studioId: job.studioId, before: { status: "issued" }, after: { status: "void", reason: "The price changed" } });
      writeAuditLog(tx, { action: "invoice.issued", entityType: "Invoice", entityId: invoice.id, user, studioId: job.studioId, after: { invoiceNumber: invoice.invoiceNumber, total: invoice.total, status: "issued" } });
    }
    const refund = entries.reduce((n, e) => n + e.returnPaise, 0), jobRef = db.collection(COLLECTIONS.jobs()).doc(job.id);
    let removalId: string | undefined;
    tx.set(db.collection(COLLECTIONS.approvals()).doc(made.id), { ...made, status: "approved", respondedAt: now, respondedBy: user.uid } satisfies ApprovalRequest);
    if (agreed) tx.create(db.collection(COLLECTIONS.consultApprovedDeltas()).doc(made.id), { approvalId: made.id, jobId: job.id, tenantId: job.tenantId, customerId: job.customerId, quoteHash: agreed.quoteHash, amountPaise: -off, approvedByCustomerId: job.customerId, approvedAt: now });
    tx.update(jobRef, {
      totalAmount: total, additionalWorkDelta: job.additionalWorkDelta - off, updatedAt: now, ...(next && !next.existing ? { invoiceId: next.invoice.id } : {}),
      ...(left !== null && job.combinedSettlement ? { combinedSettlement: { ...job.combinedSettlement, balanceDuePaise: left - off } } : {}),
    });
    if (refund > 0 && booking) {
      removalId = `off_${(booking.serviceRemovals?.length ?? 0) + 1}`;
      const back: ServiceRemoval = { id: removalId, serviceId: `price:${made.id}`, name: made.serviceName, pricePaise: off, feePaise: 0, refundPaise: refund, entries, status: "awaiting_admin", removedAt: now, removedBy: "admin", approvedBy: null, approvedAt: null };
      tx.update(db.collection(COLLECTIONS.bookings()).doc(booking.id), { serviceRemovals: [...(booking.serviceRemovals ?? []), back], serviceRefundWaiting: true, updatedAt: now });
      if (bill) tx.update(bill.ref, { refundedPaise: (bill.data.refundedPaise ?? 0) + refund, removedLines: [...(bill.data.removedLines ?? []), { serviceId: back.serviceId, name: back.name, amountPaise: refund, at: now }], updatedAt: now });
    }
    writeAuditLog(tx, {
      action: "job.price_overridden", entityType: "ServiceJob", entityId: job.id, user, studioId: job.studioId,
      before: { totalAmount: job.totalAmount }, after: { totalAmount: total }, metadata: { reason, mode: "price_off", refundPaise: refund },
    });
    return { offPaise: off, refundPaise: refund, ...(removalId ? { removalId } : {}) };
  };
}
