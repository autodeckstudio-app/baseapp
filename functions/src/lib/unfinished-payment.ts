// An online payment somebody started and never finished must not wait in Office for ever (owner, 28 Dec 2026).
// Razorpay is always asked first: money that did arrive completes the payment the normal way, and only a payment with no
// money on it is closed. Money that still lands after that goes through the webhook, which can complete a closed payment
// (a gift turns on, a visit or Club plan that ended goes to the refund list), so nothing paid is ever lost.
import type { Firestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import { HttpsError } from "firebase-functions/v2/https";
import type { AuthorizedUser } from "@autodeck/auth";
import type { Booking, Membership, Payment, ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import { isOpenOnline } from "./close-open-payments.js";
import { releaseCountedWash } from "./counted-wash.js";
import type { PaymentProvider } from "./payment-provider.js";
import { getPaymentProvider } from "./razorpay-provider.js";
import { processProviderEvent } from "./razorpay-webhook.js";

/** paid: the money was there and is saved now. closed: no money, cleared. waiting: someone may be paying this minute. review: money
 *  arrived that does not fit, and Office has an alert. done: it was already settled. */
export type UnfinishedResult = "paid" | "closed" | "waiting" | "review" | "done";

/** Nobody is still on a payment page after this. Same as the time a booking holds its slot. */
const STILL_PAYING_MS = 15 * 60_000;
/** Left alone this long, it clears by itself. */
const OLD_MS = 24 * 3600_000;

const isWaiting = (p: Pick<Payment, "status"> | undefined): boolean => p?.status === "pending" || p?.status === "processing";
const systemUser = (tenantId: string): AuthorizedUser => ({ uid: "system", displayName: "AutoDeck", email: null, claims: { role: "system", tenantId, studioId: null } }) as unknown as AuthorizedUser;

/** What Razorpay holds for this payment: every order ever made for it, and its link. */
async function askRazorpay(p: Payment, provider: PaymentProvider): Promise<{ captured: { id: string; amount: number; currency: string; orderId: string } | null; onItsWay: boolean }> {
  const orders = new Set([p.razorpayOrderId, ...(p.priorOrderIds ?? [])].filter((id): id is string => !!id));
  for (const linkId of new Set([p.razorpayPaymentLinkId, ...(p.priorLinkIds ?? [])].filter((id): id is string => !!id))) {
    const link = await provider.fetchPaymentLink(linkId);
    if (link?.providerOrderId) orders.add(link.providerOrderId);
  }
  let onItsWay = false;
  for (const orderId of orders) {
    for (const attempt of await provider.listOrderPayments(orderId)) {
      if (attempt.status === "captured") return { captured: { id: attempt.id, amount: attempt.amount, currency: attempt.currency, orderId }, onItsWay: false };
      if (attempt.status === "authorized") onItsWay = true;
    }
  }
  return { captured: null, onItsWay };
}

/** Finds out whether the money came, then saves it as paid or clears it. `keepOpen` only looks, and never closes. */
export async function settleUnfinished(
  db: Firestore, payment: Payment,
  i: { user: AuthorizedUser; nowMs?: number; keepOpen?: boolean; linkNow?: boolean; provider?: PaymentProvider },
): Promise<UnfinishedResult> {
  if (!isWaiting(payment)) return "done";
  const nowMs = i.nowMs ?? Date.now();
  if (isOpenOnline(payment)) {
    // A sent link nobody opened can be closed at once: Razorpay refuses to close one that is being paid.
    const onlyLink = i.linkNow && !!payment.razorpayPaymentLinkId && !payment.razorpayOrderId && !payment.priorOrderIds?.length;
    if (!onlyLink && nowMs - Date.parse(payment.updatedAt) < STILL_PAYING_MS) return "waiting";
    const provider = i.provider ?? getPaymentProvider();
    const found = await askRazorpay(payment, provider);
    if (found.captured) {
      const { outcome } = await processProviderEvent(db, {
        eventType: "payment.captured", providerEventId: `check_${found.captured.id}`, providerPaymentId: found.captured.id, providerPaymentLinkId: null, providerRefundId: null,
        providerOrderId: found.captured.orderId, referenceId: payment.id, amount: found.captured.amount, currency: found.captured.currency,
      });
      return outcome === "completed" || outcome === "already_final" ? "paid" : "review";
    }
    if (found.onItsWay) return "waiting";
    if (i.keepOpen) return "waiting";
    if (payment.razorpayPaymentLinkId) {
      const { outcome } = await provider.cancelPaymentLink(payment.razorpayPaymentLinkId);
      if (outcome === "already_paid" || outcome === "in_progress") return "waiting";
    }
  }
  return db.runTransaction(async (tx) => {
    const ref = db.collection(COLLECTIONS.payments()).doc(payment.id);
    const p = (await tx.get(ref)).data() as Payment | undefined;
    if (!p || !isWaiting(p)) return p?.status === "completed" ? "paid" as const : "done" as const;
    if (p.updatedAt !== payment.updatedAt) return "waiting" as const; // it moved while we asked
    const planRef = p.membershipId ? db.collection(COLLECTIONS.memberships()).doc(p.membershipId) : null;
    const plan = planRef ? (await tx.get(planRef)).data() as Membership | undefined : undefined;
    const now = new Date(nowMs).toISOString();
    tx.update(ref, { status: "cancelled", paymentUrl: null, cancelledAt: now, updatedAt: now });
    writeAuditLog(tx, { action: "payment.cancelled", entityType: "Payment", entityId: p.id, user: i.user, studioId: p.studioId ?? null, before: { status: p.status }, after: { status: "cancelled", via: "never_paid" } });
    if (planRef && plan?.status === "pending") {
      tx.update(planRef, { status: "cancelled", cancelledAt: now, cancelledBy: i.user.uid, cancellationReason: "never_paid", updatedAt: now });
      releaseCountedWash(tx, db, plan);
      writeAuditLog(tx, { action: "membership.cancelled", entityType: "Membership", entityId: planRef.id, user: i.user, studioId: null, before: { status: "pending" }, after: { status: "cancelled", reason: "never_paid" } });
    }
    return "closed" as const;
  });
}

/** The price of a car changes, so a payment request for the old amount is closed first. Money that did arrive stops the change. */
export async function closeOldRequests(db: Firestore, job: Pick<ServiceJob, "id" | "tenantId" | "bookingId">, user: AuthorizedUser, provider?: PaymentProvider): Promise<void> {
  const payments = db.collection(COLLECTIONS.payments());
  const found = await Promise.all([payments.where("jobId", "==", job.id).get(), ...(job.bookingId ? [payments.where("bookingId", "==", job.bookingId).get()] : [])]);
  const open = [...new Map(found.flatMap((r) => r.docs).map((d) => [d.id, d.data() as Payment])).values()].filter((p) => p.tenantId === job.tenantId && isWaiting(p));
  const stop = (m: string): never => { throw new HttpsError("failed-precondition", m); };
  for (const p of open) {
    if (!isOpenOnline(p) && p.manualReference) stop("They told us they paid this already. Confirm or clear that payment first.");
    let result: UnfinishedResult;
    try { result = await settleUnfinished(db, p, { user, linkNow: true, ...(provider ? { provider } : {}) }); } catch (e) {
      if (e instanceof HttpsError) throw e;
      logger.error("The old payment link could not be closed", { paymentId: p.id, error: e instanceof Error ? e.message : String(e) });
      return stop("The old payment link could not be closed. Nothing is changed. Try again in a minute.");
    }
    if (result === "waiting") stop("They may be paying the old price right now. Try again in 15 minutes.");
    if (result === "paid") stop("They paid the old price just now, so it is saved as paid. Look at the payment again.");
    if (result === "review") stop("Money came for this car that does not match. Look at it in Payments first.");
  }
}

/** A visit that is still on may have been sent this link, so only a visit that ended is cleared without a tap. */
async function visitStillOn(db: Firestore, p: Payment): Promise<boolean> {
  if (p.jobId) {
    const j = (await db.collection(COLLECTIONS.jobs()).doc(p.jobId).get()).data() as ServiceJob | undefined;
    return !!j && j.status !== "CANCELLED" && j.paymentStatus !== "paid";
  }
  if (!p.bookingId) return false;
  const b = (await db.collection(COLLECTIONS.bookings()).doc(p.bookingId).get()).data() as Booking | undefined;
  return !!b && b.status !== "CANCELLED" && b.status !== "EXPIRED";
}

/** Every hour, inside a job that already runs: online payments older than a day are checked and cleared. A Club plan has its own
 *  waiting time, so here it is only checked, before the sweep that ends it. One that fails is tried again next hour. */
export async function clearUnfinishedPayments(db: Firestore, nowMs = Date.now(), provider?: PaymentProvider): Promise<Record<UnfinishedResult, number>> {
  const count: Record<UnfinishedResult, number> = { paid: 0, closed: 0, waiting: 0, review: 0, done: 0 };
  const rows = await db.collection(COLLECTIONS.payments()).where("method", "==", "razorpay_payment_link").where("status", "in", ["pending", "processing"]).get();
  const old = rows.docs.map((d) => d.data() as Payment).filter((p) => nowMs - Date.parse(p.createdAt) >= OLD_MS).slice(0, 200);
  for (const p of old) {
    try {
      const keepOpen = !!p.membershipId || await visitStillOn(db, p);
      count[await settleUnfinished(db, p, { user: systemUser(p.tenantId), nowMs, keepOpen, ...(provider ? { provider } : {}) })]++;
    } catch (e) {
      logger.warn("An unfinished payment could not be checked; it is tried again next hour", { paymentId: p.id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return count;
}

export async function readPayment(db: Firestore, id: string, tenantId: string): Promise<Payment> {
  const p = (await db.collection(COLLECTIONS.payments()).doc(id).get()).data() as Payment | undefined;
  if (!p || p.tenantId !== tenantId) throw new HttpsError("not-found", "Payment not found.");
  return p;
}
