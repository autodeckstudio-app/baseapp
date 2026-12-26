import {decideCombinedReturn} from '../../lib/combined-return.js';
import{isDeepStrictEqual}from "node:util";
// A paid visit that ended because the car did not come: the late charge of its own rules, the rest goes back. The admin may charge less or nothing, never more.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { z } from "zod";
import { cancelTerms, type Booking, type Payment, type Service } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertTenant, assertStudio } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { closeOpenPayments, readOpenPayments } from "../../lib/close-open-payments.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { reserveRefund,planReserveInTx,applyReserveInTx, refundablePaise } from "../../lib/refund-outbox.js";
import { bookingKinds } from "../../lib/booking-kinds.js";

const NOTE = "The late charge from their booking applies. The rest goes back after you approve it.";

const contactSchema = z.object({
  bookingId: z.string().min(1),
  channel: z.enum(["phone", "whatsapp", "in_person"]),
  note: z.string().trim().min(3).max(500),
}).strict();

const previewSchema = z.object({ bookingId: z.string().min(1) }).strict();

const resolveSchema = z.object({
  bookingId: z.string().min(1),
  resolution: z.enum(["charge", "waive", "reopen"]),
  /** Leave out for the charge of the booking's rules. A smaller amount is the admin's choice. */
  chargePaise: z.number().int().min(0).nullish(),
  reason: z.string().trim().min(3).max(500),
}).strict();

async function lateCharge(db: FirebaseFirestore.Firestore, booking: Booking & { id: string }, captured: number) {
  const categories = await bookingKinds(db, booking);
  const chargePaise = Math.min(captured, cancelTerms(booking, { categories, scheduledAtMs: Date.parse(booking.scheduledAt), nowMs: Date.now() }).feePaise);
  return { key: "late_charge", chargePaise, refundPaise: captured - chargePaise };
}

interface NoShowContext {
  booking: Booking & { id: string };
  payment: Payment | null;
}

async function loadNoShow(db: FirebaseFirestore.Firestore, bookingId: string): Promise<NoShowContext> {
  const snap = await db.collection(COLLECTIONS.bookings()).doc(bookingId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Booking not found.");
  const booking = { ...(snap.data() as Booking), id: snap.id };
  if (booking.status !== "CANCELLED" || !booking.missedAt) {
    throw new HttpsError("failed-precondition", "Only a booking auto-cancelled as a no-show can be reviewed here.");
  }
  let payment: Payment | null = null;
  if(booking.combinedPayment){const payments=await db.collection(COLLECTIONS.payments()).where("bookingId","==",bookingId).limit(21).get();const captured=payments.docs.map(d=>d.data()as Payment).filter(p=>p.status==="completed"||p.status==="partially_refunded");if(payments.size>20||captured.length>1)throw new HttpsError("failed-precondition","Multiple captured payments need a combined refund review.");payment=captured[0]??null;if(payment&&(payment.tenantId!==booking.tenantId||payment.customerId!==booking.customerId||payment.studioId!==booking.studioId))throw new HttpsError("failed-precondition","Payment scope needs review.");return{booking,payment};}
  const pq = await db.collection(COLLECTIONS.payments()).where("bookingId", "==", bookingId).limit(1).get();
  if (!pq.empty) payment = pq.docs[0]!.data() as Payment;
  return { booking, payment };
}

function assertAdmin(user: ReturnType<typeof extractUser>) {
  if (!["admin"].includes(user.claims.role)) {
    throw new HttpsError("permission-denied", "Admin role required for no-show review.");
  }
}

// Read-back of the stored no-show outcome for the resolved panel. The refund
// amount and state come from the authoritative refund request, never
// recomputed from booking fields; a missing request yields nulls and the
// client labels status conservatively.
export const getNoShowResolution = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertAdmin(user);
  const data = validate(previewSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "booking.noshow");
  const db = getFirestore();
  const { booking } = await loadNoShowAny(db, data.bookingId);
  assertTenant(user, booking.tenantId);
  assertStudio(user, booking.studioId, "Booking");
  const combined=(booking as any).combinedReturn;
  if(combined)return{bookingId:data.bookingId,resolution:(booking as any).noShowResolution??null,chargePaise:combined.feePaise,refundRequestId:null,refundAmountPaise:combined.refundPaise,refundStatus:combined.status};
  const resolution = (booking as { noShowResolution?: string }).noShowResolution ?? null;
  const chargePaise = (booking as { noShowChargePaise?: number }).noShowChargePaise ?? 0;
  const refundRequestId = (booking as { noShowRefundRequestId?: string }).noShowRefundRequestId ?? null;
  let refundAmountPaise: number | null = null;
  let refundStatus: string | null = null;
  if (refundRequestId) {
    const rr = await db.collection(COLLECTIONS.refundRequests()).doc(refundRequestId).get();
    if (rr.exists) {
      const d = rr.data() as { amountPaise?: number; status?: string };
      refundAmountPaise = d.amountPaise ?? null;
      refundStatus = d.status ?? null;
    }
  }
  return { bookingId: data.bookingId, resolution, chargePaise, refundRequestId, refundAmountPaise, refundStatus };
});

async function loadNoShowAny(db: FirebaseFirestore.Firestore, bookingId: string): Promise<NoShowContext> {
  const snap = await db.collection(COLLECTIONS.bookings()).doc(bookingId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Booking not found.");
  const booking = { ...(snap.data() as Booking), id: snap.id };
  let payment: Payment | null = null;
  const pq = await db.collection(COLLECTIONS.payments()).where("bookingId", "==", bookingId).limit(1).get();
  if (!pq.empty) payment = pq.docs[0]!.data() as Payment;
  return { booking, payment };
}

export const recordNoShowContact = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertAdmin(user);
  const data = validate(contactSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "booking.noshow");
  const db = getFirestore();
  const { booking } = await loadNoShowAny(db, data.bookingId);
  assertTenant(user, booking.tenantId);
  assertStudio(user, booking.studioId, "Booking");
  const now = new Date().toISOString();
  const entry = { at: now, by: user.uid, channel: data.channel, note: data.note };
  await db.collection(COLLECTIONS.bookings()).doc(data.bookingId).update({
    noShowContactLog: [...((booking as { noShowContactLog?: unknown[] }).noShowContactLog ?? []), entry],
    updatedAt: now,
  });
  return { recorded: true, at: now };
});

export const previewNoShowResolution = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertAdmin(user);
  const data = validate(previewSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "booking.noshow");
  const db = getFirestore();
  const candidate=(await db.collection(COLLECTIONS.bookings()).doc(data.bookingId).get()).data()as Booking|undefined;
  if(candidate?.combinedPayment){assertTenant(user,candidate.tenantId);assertStudio(user,candidate.studioId,'Booking');const p=await decideCombinedReturn(db,user,{bookingId:data.bookingId,reason:'Preview no-show allocation',feeAction:'charge',preview:true},'admin','no_show');const late={key:'late_charge',chargePaise:p.feePaise,refundPaise:p.refundPaise};return{bookingId:data.bookingId,capturedPaise:p.paidPaise,candidates:[late,{key:'waive',chargePaise:0,refundPaise:p.paidPaise}],mappedDefault:late,policyNote:NOTE};}
  const { booking, payment } = await loadNoShow(db, data.bookingId);
  assertTenant(user, booking.tenantId);
  assertStudio(user, booking.studioId, "Booking");
  const captured = payment && payment.status === "completed" ? payment.amount : 0;
  const late = await lateCharge(db, booking, captured);
  return { bookingId: data.bookingId, capturedPaise: captured, candidates: [late, { key: "waive", chargePaise: 0, refundPaise: captured }], mappedDefault: late, policyNote: NOTE };
});

export const resolveNoShow = onCall({ region: "asia-south1", secrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"], enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertAdmin(user);
  const data = validate(resolveSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "booking.noshow");
  const db = getFirestore();
  const candidate=(await db.collection(COLLECTIONS.bookings()).doc(data.bookingId).get()).data()as Booking|undefined;
  if(candidate?.combinedPayment){assertTenant(user,candidate.tenantId);assertStudio(user,candidate.studioId,'Booking');if(data.resolution==='reopen')throw new HttpsError('failed-precondition','Reopen requires a new capacity-checked booking.');const closed=await closeOpenPayments(await readOpenPayments(db,data.bookingId));return decideCombinedReturn(db,user,{bookingId:data.bookingId,reason:data.reason,feeAction:data.resolution==='waive'?'waive':'charge'},'admin','no_show',data.chargePaise,closed);}
  const { booking, payment } = await loadNoShow(db, data.bookingId);
  assertTenant(user, booking.tenantId);
  assertStudio(user, booking.studioId, "Booking");
  const now = new Date().toISOString();

  if (data.resolution === "reopen") {
    // Held: the missed booking is CANCELLED and the reschedule machinery only
    // moves CONFIRMED bookings. A truthful, capacity-checked reopen needs its
    // own reviewed path rather than a shortcut around cancel state.
    throw new HttpsError("failed-precondition", "Reopen is held: rebook the customer through the normal booking flow so capacity is checked there.");
  }

  if ((booking as { noShowResolution?: string }).noShowResolution) {
    throw new HttpsError("already-exists", "This no-show is already resolved.");
  }

  const capturedNow = payment && payment.status === "completed" ? payment.amount : 0;
  const mapped = await lateCharge(db, booking, capturedNow);
  const charge = data.resolution === "waive" ? 0 : data.chargePaise ?? mapped.chargePaise;
  if (charge > mapped.chargePaise) throw new HttpsError("invalid-argument", "The charge cannot be more than the customer agreed to.");
  const deviation = data.resolution === "charge" && charge !== mapped.chargePaise;

  let refundRequestId: string | null = null;
  if (payment && payment.status === "completed") {
    const captured = payment.amount;
    if (charge > captured) throw new HttpsError("invalid-argument", "Charge exceeds the captured amount.");
    const refund = captured - charge;
    if (refund > 0) {
      if (payment.method !== "razorpay_payment_link") {
        throw new HttpsError("failed-precondition", "Manual-payment refunds settle outside the provider; record them through the held manual flow.");
      }
      if (refund > refundablePaise(payment)) throw new HttpsError("failed-precondition", "Refund exceeds the refundable balance.");
      try {
        refundRequestId = (await reserveRefund(db, {
          payment, amountPaise: refund, reason: `No-show resolution (${data.resolution}): ${data.reason}`, createdBy: user.uid,
        })).requestId;
      } catch (err) {
        throw new HttpsError("failed-precondition", err instanceof Error ? err.message : "Could not reserve refund.");
      }
    }
  }

  await db.collection(COLLECTIONS.bookings()).doc(data.bookingId).update({
    noShowResolution: data.resolution,
    noShowChargePaise: charge,
    noShowResolvedAt: now,
    noShowResolvedBy: user.uid,
    noShowReason: data.reason,
    noShowMappedDefaultPaise: mapped.chargePaise,
    ...(deviation ? { noShowChargeException: true } : {}),
    ...(refundRequestId ? { noShowRefundRequestId: refundRequestId, refundStatus: "reserved" } : {}),
    cancellationFeeStatus: data.resolution === "waive" ? "waived" : "withheld",
    updatedAt: now,
  });

  const dbTx = await db.runTransaction(async (tx) => {
    writeAuditLog(tx, {
      action: "booking.noshow_resolved",
      entityType: "Booking",
      entityId: data.bookingId,
      user,
      studioId: booking.studioId,
      after: { resolution: data.resolution, chargePaise: charge, refundRequestId, reason: data.reason, mappedDefaultPaise: mapped.chargePaise, exception: deviation || data.resolution === "waive" },
    });
    return true;
  });
  void dbTx;

  return { resolved: true, resolution: data.resolution, chargePaise: charge, refundRequestId };
});
