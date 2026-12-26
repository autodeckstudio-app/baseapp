// Extra work on a visit that was paid online when it was booked. What was paid stays paid and counts towards the new
// total; only the extra is left to pay. A visit paid in full becomes "paid before, some left", and its bill is replaced by
// one that holds everything once the rest is paid.
import { HttpsError } from "firebase-functions/v2/https";
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import type { Booking, CombinedPaymentSnapshot, Invoice, Payment, ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

const OPEN = ["pending", "processing"];
const TAKEN = ["pending", "processing", "completed"];
const settled = (): never => { throw new HttpsError("failed-precondition", "The bill is already settled. Add the extra work as one more job for this car."); };

export interface PaidBefore { payment: Payment; paymentRef: DocumentReference; bill: { ref: DocumentReference; data: Invoice } | null }

/** Null when nothing was paid on the bill itself. The full price paid when booking comes back; anything else stops the extra. */
export async function readPaidBefore(tx: Transaction, db: Firestore, job: ServiceJob, booking: Booking | undefined): Promise<PaidBefore | null> {
  const paid = await tx.get(db.collection(COLLECTIONS.payments()).where("jobId", "==", job.id).where("status", "in", TAKEN).limit(2));
  if (paid.empty) return job.paymentStatus === "paid" && job.totalAmount > 0 ? settled() : null;
  const doc = paid.docs[0]!, payment = doc.data() as Payment;
  if (paid.docs.some((d) => OPEN.includes((d.data() as Payment).status))) throw new HttpsError("failed-precondition", "A payment is open for this car. Finish or cancel it first.");
  if (paid.size > 1 || !booking || job.visitId || job.additionalWorkDelta !== 0 || job.offlineSettlement || booking.combinedPayment?.choice !== "full" || booking.advancePaymentId ||
    payment.bookingId !== booking.id || payment.customerId !== job.customerId || payment.tenantId !== job.tenantId || payment.studioId !== job.studioId ||
    payment.method !== "razorpay_payment_link" || !payment.razorpayPaymentId || payment.amount !== booking.totalAmount || payment.refundAmount) return settled();
  const [bills, refunds] = await Promise.all([
    tx.get(db.collection(COLLECTIONS.invoices()).where("jobId", "==", job.id).where("tenantId", "==", job.tenantId)),
    tx.get(db.collection(COLLECTIONS.refundRequests()).where("paymentId", "==", payment.id).limit(1)),
  ]);
  const bill = bills.docs.find((d) => (d.data() as Invoice).status !== "void");
  if (!refunds.empty) return settled();
  return { payment, paymentRef: doc.ref, bill: bill ? { ref: bill.ref, data: bill.data() as Invoice } : null };
}

/** Writes only. Returns what the job gets with its new total; empty when nothing was paid before. */
export function keepPaidBefore(tx: Transaction, db: Firestore, job: ServiceJob, before: PaidBefore | null, extraPaise: number, now: string): Partial<ServiceJob> {
  if (!before) return job.combinedSettlement ? { combinedSettlement: { ...job.combinedSettlement, balanceDuePaise: job.combinedSettlement.balanceDuePaise + extraPaise } } : {};
  const { payment, paymentRef, bill } = before;
  const combinedPayment: CombinedPaymentSnapshot = { version: 3, choice: "advance20", totalPaise: payment.amount, payNowPaise: payment.amount, balancePaise: 0, heldAdvancePaise: payment.amount };
  tx.update(paymentRef, { targetType: "booking", jobId: null, invoiceId: null, updatedAt: now });
  tx.update(db.collection(COLLECTIONS.bookings()).doc(job.bookingId!), { combinedPayment, paymentStatus: "partial", advancePaymentId: payment.id, advancePaidAt: payment.completedAt ?? now, updatedAt: now });
  if (bill) tx.update(bill.ref, { status: "void", voidedAt: now, voidedReason: "Replaced by the bill with the extra work", updatedAt: now });
  return { combinedPayment, paymentStatus: "partial", combinedSettlement: { advancePaymentId: payment.id, advanceCapturedPaise: payment.amount, balanceDuePaise: extraPaise, settlementPaymentId: null, settledAt: null } };
}
