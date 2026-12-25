/**
 * adminCancelBooking rerouted through the refund outbox (single refund
 * authority): the cancellation reserves the refund INSIDE the cancellation
 * transaction, and the callable's POST-COMMIT drain owns submission (a
 * reservation emits no provider event, so no webhook can bootstrap it).
 * The manual runner remains the idempotent backstop. Manual (non-Razorpay)
 * refunds keep the deployed record-what-the-studio-returns behavior.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { Payment } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { runCancel } from "../../functions/booking/adminCancelBooking.js";
import { runRefundOutbox } from "../../lib/refund-outbox.js";
import { MockPaymentProvider, mockProvider } from "../../lib/mock-payment-provider.js";
import { initiateRefund } from "../../functions/payment/initiateRefund.js";

const db = getFirestore();
let seq = 0;
const uid = (p: string) => `${p}-${Date.now()}-${++seq}`;
const adminUser = () => ({ uid: uid("admin"), claims: { role: "admin", tenantId: "t1", studioId: null } }) as never;
const adminAuth = () => ({ uid: uid("admin"), token: { role: "admin", tenantId: "t1", studioId: null }, rawToken: "t" });

async function seed(o: { method: string; amount?: number; scheduledInHrs?: number }) {
  await db.collection("customers").doc("c1").set({id:"c1",authUid:"c1",tenantId:"t1",deletedAt:null});
  const bookingId = uid("b");
  const jobId = uid("job");
  const payId = uid("pay");
  const invId = uid("inv");
  const scheduledAt = new Date(Date.now() + (o.scheduledInHrs ?? 2) * 3600_000).toISOString();
  await db.collection(COLLECTIONS.bookings()).doc(bookingId).set({
    id: bookingId, tenantId: "t1", studioId: "s1", customerId: "c1", serviceId: "svc1",
    status: "CONFIRMED", scheduledAt, totalAmount: o.amount ?? 100000,
    cancelCategories: [], paymentStatus: "paid",
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  });
  await db.collection(COLLECTIONS.jobs()).doc(jobId).set({
    id: jobId, tenantId: "t1", studioId: "s1", bookingId, status: "PENDING_VEHICLE",
    paymentStatus: "paid", statusHistory: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  });
  await db.collection(COLLECTIONS.payments()).doc(payId).set({
    id: payId, tenantId: "t1", studioId: "s1", targetType: "job", jobId, bookingId,
    membershipId: null, giftId: null, customerId: "c1", amount: o.amount ?? 100000, currency: "INR",
    method: o.method, status: "completed", razorpayPaymentLinkId: "pl1",
    razorpayPaymentId: o.method === "razorpay_payment_link" ? "rzp_pay_1" : null,
    razorpayOrderId: null, razorpayRefundId: null, refundAmount: null,
    manualReference: null, recordedBy: null, invoiceId: invId, providerEventId: null,
    completedAt: new Date().toISOString(), failedAt: null, cancelledAt: null, refundedAt: null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  } as Payment);
  await db.collection(COLLECTIONS.invoices()).doc(invId).set({
    // Production-shaped issued invoice: full linkage on every axis.
    id: invId, tenantId: "t1", studioId: "s1", jobId, bookingId, customerId: "c1",
    vehicleId: "v1", paymentId: payId, invoiceNumber: "INV-TEST-1",
    status: "issued", total: o.amount ?? 100000,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  });
  return { bookingId, jobId, payId, invId };
}

beforeEach(async () => {
  for (const col of [COLLECTIONS.bookings(), COLLECTIONS.jobs(), COLLECTIONS.payments(), COLLECTIONS.invoices(), COLLECTIONS.refundRequests(), COLLECTIONS.paymentRefunds(), COLLECTIONS.paymentEvents()]) {
    const snap = await db.collection(col).get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  }
  mockProvider.reset();
});

describe("adminCancelBooking -> outbox (single refund authority)", () => {
  it("razorpay cancel with late fee: atomic reservation + POST-COMMIT drain submits and projects truthfully; manual runner backstop is a no-op; legacy path refuses", async () => {
    const { bookingId, jobId, payId, invId } = await seed({ method: "razorpay_payment_link", amount: 100000, scheduledInHrs: 2 });

    const r = await runCancel(adminUser(), { bookingId, reason: "changed plans", feeAction: "charge" }, "admin");
    expect(r).toMatchObject({ success: true, feePaise: 10000, refundPaise: 90000, manualRefund: false });
    expect((r as { refundRequestId?: string }).refundRequestId).toBeTruthy();

    // Bootstrap: the post-commit drain already submitted + projected (the
    // cancellation needed NO manual runner invocation to complete).
    expect(mockProvider.initiateRefundCallCount).toBe(1); // exactly one provider submission end to end
    let pay = (await db.collection(COLLECTIONS.payments()).doc(payId).get()).data() as Payment;
    expect((pay.status as string)).toBe("partially_refunded"); // fee withheld: truthful partial
    expect(pay.refundAmount).toBe(90000);
    // The issued invoice is NEVER voided by the projection (credit-note hold).
    expect(((await db.collection(COLLECTIONS.invoices()).doc(invId).get()).data() as { status: string }).status).toBe("issued");
    // Requested -> processed: the booking carries the REAL amount and id.
    const booking = (await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>;
    expect(booking.status).toBe("CANCELLED");
    expect(booking.refundStatus).toBe("processed");
    expect(booking.refundRequestId).toBeTruthy();
    expect(booking.refundedPaise).toBe(90000);
    expect(booking.refundId).toBeTruthy();
    expect(booking.refundRequestedPaise).toBe(90000);
    const req = (await db.collection(COLLECTIONS.refundRequests()).doc(booking.refundRequestId as string).get()).data() as Record<string, unknown>;
    expect(req.status).toBe("projected");

    // Backstop: a manual runner pass is a truthful no-op (idempotent).
    const out = await runRefundOutbox(db, mockProvider, { limit: 10 });
    expect(out).toMatchObject({ submitted: 0, projected: 0, failed: 0 });
    expect(mockProvider.initiateRefundCallCount).toBe(1); // never resubmitted
    pay = (await db.collection(COLLECTIONS.payments()).doc(payId).get()).data() as Payment;
    expect(pay.refundAmount).toBe(90000);

    // Interlock: the legacy manual path refuses on the same payment.
    await expect(initiateRefund.run({ data: { paymentId: payId, reason: "second" }, auth: adminAuth() } as never))
      .rejects.toThrow();
    const job = (await db.collection(COLLECTIONS.jobs()).doc(jobId).get()).data() as Record<string, unknown>;
    expect(job.status).toBe("CANCELLED");
    expect(job.paymentStatus).toBe("partial");
  });

  it("post-commit drain provider failure: request HOLDS with the reason on it (never resubmitted), manual runner reconciles and completes", async () => {
    const { bookingId, payId } = await seed({ method: "razorpay_payment_link", amount: 100000, scheduledInHrs: 2 });
    // The provider-side refund lands in "failed" status and the response is
    // lost: a failure NOTIFICATION, not settled finality - the drain must
    // hold, not project and not resubmit.
    mockProvider.failNextRefund = true;
    const r = await runCancel(adminUser(), { bookingId, reason: "changed plans", feeAction: "waive" }, "admin");
    expect(r).toMatchObject({ success: true, refundPaise: 100000 }); // the cancellation itself succeeded
    expect(mockProvider.initiateRefundCallCount).toBe(1); // submitted exactly once
    let pay = (await db.collection(COLLECTIONS.payments()).doc(payId).get()).data() as Payment;
    expect(pay.refundAmount ?? null).toBeNull(); // nothing projected on failed evidence
    const reqId = (r as { refundRequestId?: string }).refundRequestId!;
    let req = (await db.collection(COLLECTIONS.refundRequests()).doc(reqId).get()).data() as Record<string, unknown>;
    expect(req.status).toBe("ambiguous"); // durable hold
    expect(String(req.lastError)).toMatch(/failed/); // the reason is ON the request

    // The "failed" notification turns out to be wrong (the refund actually
    // processed): the manual runner reconciles via the bound lookup - with
    // NO new submission - and projects.
    mockProvider.setStoredRefundStatus(reqId, "processed");
    const out = await runRefundOutbox(db, mockProvider, { limit: 10 });
    // "submitted" counts the request's reconciliation to submitted state,
    // NOT a provider call: the provider submission count stays at one.
    expect(out).toMatchObject({ submitted: 1, projected: 1, failed: 0 });
    expect(mockProvider.initiateRefundCallCount).toBe(1); // still exactly one provider refund
    pay = (await db.collection(COLLECTIONS.payments()).doc(payId).get()).data() as Payment;
    expect(pay.status).toBe("refunded");
    expect(pay.refundAmount).toBe(100000);
    req = (await db.collection(COLLECTIONS.refundRequests()).doc(reqId).get()).data() as Record<string, unknown>;
    expect(req.status).toBe("projected");
    void bookingId;
  });

  it("waived fee: full refund reserved, submitted by the post-commit drain, projected as fully refunded", async () => {
    const { bookingId, payId } = await seed({ method: "razorpay_payment_link", amount: 100000, scheduledInHrs: 2 });
    const r = await runCancel(adminUser(), { bookingId, reason: "studio cannot take it", feeAction: "waive" }, "admin");
    expect(r).toMatchObject({ success: true, feePaise: 0, refundPaise: 100000 });
    const out = await runRefundOutbox(db, mockProvider, { limit: 10 });
    expect(out).toMatchObject({ submitted: 0, projected: 0, failed: 0 }); // drain already settled it
    expect(mockProvider.initiateRefundCallCount).toBe(1);
    const pay = (await db.collection(COLLECTIONS.payments()).doc(payId).get()).data() as Payment;
    expect(pay.status).toBe("refunded");
    expect(pay.refundAmount).toBe(100000);
    void bookingId;
  });

  it("cash payment: manual refund is recorded as OWED, never as returned (payment completed + invoice issued + obligation marker, no outbox request)", async () => {
    const { bookingId, payId, invId } = await seed({ method: "cash", amount: 100000, scheduledInHrs: 2 });
    const r = await runCancel(adminUser(), { bookingId, reason: "changed plans", feeAction: "charge" }, "admin");
    expect(r).toMatchObject({ success: true, manualRefund: true, refundPaise: 90000, providerRefundId: null });
    // The money is still in the studio's hands at cancel time: the payment
    // stays completed and the invoice stays issued. Nothing may read as
    // "returned" before the office physically hands the cash back.
    const pay = (await db.collection(COLLECTIONS.payments()).doc(payId).get()).data() as Payment;
    expect(pay.status).toBe("completed");
    expect(pay.refundAmount ?? 0).toBe(0);
    expect(((await db.collection(COLLECTIONS.invoices()).doc(invId).get()).data() as { status: string }).status).toBe("issued");
    // The obligation is visible where the office looks: booking manualRefundDuePaise
    // and the unmarked refund_<paymentId> claim (the "manual refund obligation"
    // marker refund-outbox refuses to double-process).
    const b = (await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as { manualRefundDuePaise?: number | null; refundedPaise?: number };
    expect(b.manualRefundDuePaise).toBe(90000);
    expect(b.refundedPaise ?? 0).toBe(0);
    const claim = await db.collection(COLLECTIONS.paymentEvents()).doc(`refund_${payId}`).get();
    expect(claim.exists).toBe(true);
    expect((claim.data() as { outboxRequestId?: string }).outboxRequestId).toBeUndefined();
    const reqs = await db.collection(COLLECTIONS.refundRequests()).get();
    expect(reqs.empty).toBe(true); // no outbox involvement for manual money
    // A second cancel of the same booking is the designed idempotent return
    // (alreadyCancelled) and cannot double-record the obligation: still one
    // claim doc, unchanged amount.
    const again = await runCancel(adminUser(), { bookingId, reason: "again", feeAction: "charge" }, "admin");
    expect(again).toMatchObject({ success: true, alreadyCancelled: true });
    const b2 = (await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as { manualRefundDuePaise?: number | null };
    expect(b2.manualRefundDuePaise).toBe(90000);
  });

  it("a malformed Razorpay payment (no provider payment id) HOLDS - never falls through to a fake manual refund", async () => {
    const bookingId = uid("b"); const jobId = uid("job"); const payId = uid("pay");
    await db.collection(COLLECTIONS.bookings()).doc(bookingId).set({
      id: bookingId, tenantId: "t1", studioId: "s1", customerId: "c1", serviceId: "svc1",
      status: "CONFIRMED", scheduledAt: new Date(Date.now() + 2 * 3600_000).toISOString(),
      totalAmount: 100000, cancelCategories: [], paymentStatus: "paid",
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    await db.collection(COLLECTIONS.jobs()).doc(jobId).set({
      id: jobId, tenantId: "t1", studioId: "s1", bookingId, status: "PENDING_VEHICLE",
      paymentStatus: "paid", statusHistory: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    await db.collection(COLLECTIONS.payments()).doc(payId).set({
      id: payId, tenantId: "t1", studioId: "s1", targetType: "job", jobId, bookingId,
      membershipId: null, giftId: null, customerId: "c1", amount: 100000, currency: "INR",
      method: "razorpay_payment_link", status: "completed", razorpayPaymentLinkId: "pl1",
      razorpayPaymentId: null, razorpayOrderId: null, razorpayRefundId: null, refundAmount: null,
      manualReference: null, recordedBy: null, invoiceId: null, providerEventId: null,
      completedAt: new Date().toISOString(), failedAt: null, cancelledAt: null, refundedAt: null,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    } as Payment);
    await expect(runCancel(adminUser(), { bookingId, reason: "x", feeAction: "waive" }, "admin"))
      .rejects.toThrow(/missing its provider payment id/);
    const booking = (await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>;
    expect(booking.status).toBe("CONFIRMED"); // NOT cancelled
    const pay = (await db.collection(COLLECTIONS.payments()).doc(payId).get()).data() as Payment;
    expect(pay.status).toBe("completed"); // never marked refunded
    const reqs = await db.collection(COLLECTIONS.refundRequests()).get();
    expect(reqs.empty).toBe(true);
  });

  it("barrier: a job that STARTS between the initial read and the commit refuses the cancel and leaves NO reservation, NO guard, NO provider call", { timeout: 30000 }, async () => {
    const { bookingId, jobId, payId } = await seed({ method: "razorpay_payment_link", amount: 100000, scheduledInHrs: 2 });
    // Interleave: work starts on the job AFTER runCancel's initial reads but
    // BEFORE its cancellation transaction begins - the transaction's fresh
    // revalidation must refuse, and nothing may survive. (Writing the job
    // from outside an OPEN transaction would deadlock against its locks in
    // the emulator, so the barrier fires before the transaction starts.)
    const origRun = db.runTransaction.bind(db);
    let interleaved = false;
    (db as unknown as { runTransaction: unknown }).runTransaction = async (cb: (tx: unknown) => Promise<unknown>) => {
      if (!interleaved) {
        interleaved = true;
        await db.collection(COLLECTIONS.jobs()).doc(jobId).update({ status: "IN_PROGRESS", updatedAt: new Date().toISOString() });
      }
      return origRun(cb);
    };
    await expect(runCancel(adminUser(), { bookingId, reason: "race", feeAction: "waive" }, "admin"))
      .rejects.toThrow(/already started/);
    (db as unknown as { runTransaction: unknown }).runTransaction = origRun;
    expect(interleaved).toBe(true); // the barrier actually fired mid-transaction
    const booking = (await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>;
    expect(booking.status).toBe("CONFIRMED");
    const pay = (await db.collection(COLLECTIONS.payments()).doc(payId).get()).data() as Payment;
    expect(pay.status).toBe("completed");
    const reqs = await db.collection(COLLECTIONS.refundRequests()).get();
    expect(reqs.empty).toBe(true); // no standalone runnable reservation
    const out = await runRefundOutbox(db, mockProvider, { limit: 10 });
    expect(out).toMatchObject({ submitted: 0, projected: 0, failed: 0 });
    expect(mockProvider.initiateRefundCallCount).toBe(0);
  });

  it("double-tap: two concurrent cancels commit exactly ONE reservation and ONE cancellation", { timeout: 45000 }, async () => {
    const { bookingId, payId } = await seed({ method: "razorpay_payment_link", amount: 100000, scheduledInHrs: 2 });
    const [r1, r2] = await Promise.allSettled([
      runCancel(adminUser(), { bookingId, reason: "tap1", feeAction: "waive" }, "admin"),
      runCancel(adminUser(), { bookingId, reason: "tap2", feeAction: "waive" }, "admin"),
    ]);
    const ok = [r1, r2].filter((r) => r.status === "fulfilled");
    expect(ok.length).toBe(1);
    const reqs = await db.collection(COLLECTIONS.refundRequests()).get();
    expect(reqs.docs.filter((d) => d.id.startsWith("rr_")).length).toBe(1);
    expect(mockProvider.initiateRefundCallCount).toBe(1); // winner's drain submitted exactly once
    const out = await runRefundOutbox(db, mockProvider, { limit: 10 });
    expect(out).toMatchObject({ submitted: 0, projected: 0, failed: 0 }); // backstop no-op
    const pay = (await db.collection(COLLECTIONS.payments()).doc(payId).get()).data() as Payment;
    expect(pay.refundAmount).toBe(100000); // exactly once
  });

  it("a reserve failure cancels NOTHING (booking stays live, no partial state)", { timeout: 30000 }, async () => {
    const { bookingId, payId } = await seed({ method: "razorpay_payment_link", amount: 100000, scheduledInHrs: 2 });
    // Pre-claim via the legacy path's claim doc shape so the reservation refuses.
    await db.collection(COLLECTIONS.paymentEvents()).doc(`refund_${payId}`).set({ paymentId: payId, claimedAt: new Date().toISOString() });
    await expect(runCancel(adminUser(), { bookingId, reason: "x", feeAction: "waive" }, "admin"))
      .rejects.toThrow(/NOT cancelled/i);
    const booking = (await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>;
    expect(booking.status).toBe("CONFIRMED"); // untouched
    const pay = (await db.collection(COLLECTIONS.payments()).doc(payId).get()).data() as Payment;
    expect(pay.status).toBe("completed");
  });
});

describe("cross-vintage interlock (old Oct-20 producer vs outbox reservation)", () => {
  // Faithful simulation of the DEPLOYED Oct-20 producer's claim transaction
  // (verified against the live console source): it reads the booking, the
  // payment and the claim doc; refuses when the booking is already CANCELLED
  // or the payment is no longer "completed" or a claim exists; else claims.
  const legacyClaimTx = async (payId: string, bookingId: string) => {
    const ref = db.collection(COLLECTIONS.paymentEvents()).doc(`refund_${payId}`);
    const bookingRef = db.collection(COLLECTIONS.bookings()).doc(bookingId);
    const paymentRef = db.collection(COLLECTIONS.payments()).doc(payId);
    await db.runTransaction(async (tx) => {
      const [b, p, ev] = await Promise.all([tx.get(bookingRef), tx.get(paymentRef), tx.get(ref)]);
      if ((b.data() as { status?: string } | undefined)?.status === "CANCELLED") throw new Error("failed-precondition: This booking was just cancelled.");
      if ((p.data() as { status?: string } | undefined)?.status !== "completed") throw new Error("failed-precondition: The payment changed. Reload and try again.");
      if (ev.exists) throw new Error("already-exists: A refund has already been started for this payment.");
      tx.set(ref, { paymentId: payId, claimedAt: new Date().toISOString(), claimedBy: "legacy-sim", bookingId, amount: 90000 });
    });
  };

  it("legacy claim committed FIRST: the new cancellation refuses and neither cancels nor reserves nor submits", async () => {
    const { bookingId, payId } = await seed({ method: "razorpay_payment_link", amount: 100000, scheduledInHrs: 2 });
    await legacyClaimTx(payId, bookingId);
    await expect(runCancel(adminUser(), { bookingId, reason: "changed plans", feeAction: "charge" }, "admin"))
      .rejects.toThrow(/manual refund obligation/);
    const booking = (await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>;
    expect(booking.status).toBe("CONFIRMED");
    expect(mockProvider.initiateRefundCallCount).toBe(0);
    expect((await db.collection(COLLECTIONS.refundRequests()).get()).size).toBe(0);
  });

  it("reservation committed FIRST: while the reservation is ACTIVE the legacy claim transaction conflicts onto the tombstone and aborts before any provider call; after projection the tombstone is released", async () => {
    // Keep the refund pending at the provider so the reservation stays active
    // (the tombstone's lifetime is the active window by design).
    mockProvider.nextRefundStatus = "pending";
    const { bookingId, payId } = await seed({ method: "razorpay_payment_link", amount: 100000, scheduledInHrs: 2 });
    const r = await runCancel(adminUser(), { bookingId, reason: "changed plans", feeAction: "charge" }, "admin");
    expect(r.success).toBe(true);
    expect(mockProvider.initiateRefundCallCount).toBe(1); // the new drain exactly once
    // The active reservation's tombstone carries the outbox marker.
    const tomb = (await db.collection(COLLECTIONS.paymentEvents()).doc(`refund_${payId}`).get()).data() as Record<string, unknown>;
    expect(tomb).toMatchObject({ claimedBy: "refund-outbox" });
    expect(typeof tomb.outboxRequestId).toBe("string");
    // The legacy producer's claim transaction now aborts - on the CANCELLED
    // booking read or on the tombstone's already-exists, both BEFORE any
    // provider call. (Two independent layers of the interlock.)
    await expect(legacyClaimTx(payId, bookingId)).rejects.toThrow(/already-exists|just cancelled/);
    expect(mockProvider.initiateRefundCallCount).toBe(1); // unchanged: no second submission
    // After the provider reports processed and a pass projects, the tombstone
    // is released: the payment's own refunded status now blocks legacy paths,
    // and later partial refunds of the same payment are not wedged.
    mockProvider.setStoredRefundStatus((tomb.outboxRequestId as string), "processed");
    const out = await runRefundOutbox(db, mockProvider, { limit: 10 });
    expect(out.projected).toBe(1);
    expect((await db.collection(COLLECTIONS.paymentEvents()).doc(`refund_${payId}`).get()).exists).toBe(false);
    expect(mockProvider.initiateRefundCallCount).toBe(1);
  });
});

describe("payment mutations between preview read and commit", () => {
  it("barrier: a payment that starts PROCESSING before the transaction refuses the cancel - no refund, no reservation", { timeout: 30000 }, async () => {
    const { bookingId, payId } = await seed({ method: "razorpay_payment_link", amount: 100000, scheduledInHrs: 2 });
    const origRun = db.runTransaction.bind(db);
    let interleaved = false;
    (db as unknown as { runTransaction: unknown }).runTransaction = async (cb: (tx: unknown) => Promise<unknown>) => {
      if (!interleaved) {
        interleaved = true;
        await db.collection(COLLECTIONS.payments()).doc(payId).update({ status: "processing", updatedAt: new Date().toISOString() });
      }
      return origRun(cb);
    };
    await expect(runCancel(adminUser(), { bookingId, reason: "race", feeAction: "waive" }, "admin"))
      .rejects.toThrow(/online payment was just started/);
    (db as unknown as { runTransaction: unknown }).runTransaction = origRun;
    expect(interleaved).toBe(true);
    expect(((await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>).status).toBe("CONFIRMED");
    expect((await db.collection(COLLECTIONS.refundRequests()).get()).empty).toBe(true);
    expect(mockProvider.initiateRefundCallCount).toBe(0);
  });

  it("barrier: a SECOND completed payment appearing before the transaction refuses the cancel - never refunds the wrong captured amount", { timeout: 30000 }, async () => {
    const { bookingId, jobId } = await seed({ method: "razorpay_payment_link", amount: 100000, scheduledInHrs: 2 });
    const origRun = db.runTransaction.bind(db);
    let interleaved = false;
    (db as unknown as { runTransaction: unknown }).runTransaction = async (cb: (tx: unknown) => Promise<unknown>) => {
      if (!interleaved) {
        interleaved = true;
        await db.collection(COLLECTIONS.payments()).doc("pay_late").set({
          id: "pay_late", tenantId: "t1", studioId: "s1", targetType: "job", jobId, bookingId,
          membershipId: null, giftId: null, customerId: "c1", amount: 40000, currency: "INR",
          method: "razorpay_payment_link", status: "completed", razorpayPaymentLinkId: "pl2",
          razorpayPaymentId: "rzp_pay_2", razorpayOrderId: null, razorpayRefundId: null, refundAmount: null,
          manualReference: null, recordedBy: null, invoiceId: null, providerEventId: null,
          completedAt: new Date().toISOString(), failedAt: null, cancelledAt: null, refundedAt: null,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        });
      }
      return origRun(cb);
    };
    await expect(runCancel(adminUser(), { bookingId, reason: "race", feeAction: "waive" }, "admin"))
      .rejects.toThrow(/more than one payment/);
    (db as unknown as { runTransaction: unknown }).runTransaction = origRun;
    expect(interleaved).toBe(true);
    expect(((await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>).status).toBe("CONFIRMED");
    expect((await db.collection(COLLECTIONS.refundRequests()).get()).empty).toBe(true);
    expect(mockProvider.initiateRefundCallCount).toBe(0);
  });
});

describe("refund ownership validation (both methods)", () => {
  it("manual path: a same-tenant payment linked to a DIFFERENT booking refuses the cancel - no payment/invoice writes", { timeout: 30000 }, async () => {
    const { bookingId, payId } = await seed({ method: "cash", amount: 100000, scheduledInHrs: 2 });
    await db.collection(COLLECTIONS.payments()).doc(payId).update({ bookingId: "bOTHER" });
    await expect(runCancel(adminUser(), { bookingId, reason: "changed plans", feeAction: "waive" }, "admin"))
      .rejects.toThrow(/no longer linked to this booking/);
    expect(((await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>).status).toBe("CONFIRMED");
    expect(((await db.collection(COLLECTIONS.payments()).doc(payId).get()).data() as Payment).status).toBe("completed");
  });

  it("manual path: a foreign-studio payment refuses the cancel", { timeout: 30000 }, async () => {
    const { bookingId, payId } = await seed({ method: "cash", amount: 100000, scheduledInHrs: 2 });
    await db.collection(COLLECTIONS.payments()).doc(payId).update({ studioId: "sFOREIGN" });
    await expect(runCancel(adminUser(), { bookingId, reason: "changed plans", feeAction: "waive" }, "admin"))
      .rejects.toThrow(/does not belong to this booking's studio/);
    expect(((await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>).status).toBe("CONFIRMED");
  });
});

describe("bounded overflow behavior", () => {
  it("more than 10 payment records on the job fails closed", { timeout: 30000 }, async () => {
    const { bookingId, jobId } = await seed({ method: "cash", amount: 100000, scheduledInHrs: 2 });
    for (let n = 0; n < 11; n++) {
      await db.collection(COLLECTIONS.payments()).doc(`pay_extra_${n}`).set({
        id: `pay_extra_${n}`, tenantId: "t1", studioId: "s1", targetType: "job", jobId, bookingId,
        membershipId: null, giftId: null, customerId: "c1", amount: 100, currency: "INR",
        method: "cash", status: "pending", razorpayPaymentLinkId: null, razorpayPaymentId: null,
        razorpayOrderId: null, razorpayRefundId: null, refundAmount: null,
        manualReference: null, recordedBy: null, invoiceId: null, providerEventId: null,
        completedAt: null, failedAt: null, cancelledAt: null, refundedAt: null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      });
    }
    await expect(runCancel(adminUser(), { bookingId, reason: "x reason", feeAction: "waive" }, "admin"))
      .rejects.toThrow(/too many payment records/);
    expect(((await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>).status).toBe("CONFIRMED");
  });

  it("a second job on the booking fails closed instead of silently picking one", { timeout: 30000 }, async () => {
    const { bookingId, jobId } = await seed({ method: "cash", amount: 100000, scheduledInHrs: 2 });
    await db.collection(COLLECTIONS.jobs()).doc("job_second").set({
      id: "job_second", tenantId: "t1", studioId: "s1", bookingId, status: "PENDING_VEHICLE",
      paymentStatus: "unpaid", statusHistory: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    await expect(runCancel(adminUser(), { bookingId, reason: "x reason", feeAction: "waive" }, "admin"))
      .rejects.toThrow('Booking jobs need review before cancellation.');
    expect(((await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>).status).toBe("CONFIRMED");
    void jobId;
  });
});

describe("invoice binding", () => {
  it("a same-tenant invoice linked to a different payment refuses the cancel", { timeout: 30000 }, async () => {
    const { bookingId, payId } = await seed({ method: "cash", amount: 100000, scheduledInHrs: 2 });
    const paySnap = await db.collection(COLLECTIONS.payments()).doc(payId).get();
    const invId = (paySnap.data() as Payment).invoiceId;
    expect(invId).toBeTruthy();
    await db.collection(COLLECTIONS.invoices()).doc(invId!).update({ paymentId: "payFOREIGN" });
    await expect(runCancel(adminUser(), { bookingId, reason: "changed plans", feeAction: "waive" }, "admin"))
      .rejects.toThrow(/does not belong to this payment/);
    expect(((await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Record<string, unknown>).status).toBe("CONFIRMED");
  });
});

describe("new booking-target advance cancellation composition",()=>{it.each([48,2])("finds paid jobless advance and refunds under existing policy, schedule hours=%s",async hours=>{const x=await seed({method:"razorpay_payment_link",amount:100000,scheduledInHrs:hours});await db.collection(COLLECTIONS.jobs()).doc(x.jobId).delete();await db.collection(COLLECTIONS.invoices()).doc(x.invId).delete();await db.collection(COLLECTIONS.bookings()).doc(x.bookingId).update({advancePaymentId:x.payId,payMode:"studio",totalAmount:100000});await db.collection(COLLECTIONS.payments()).doc(x.payId).update({targetType:"booking",jobId:null,invoiceId:null,amount:20000});const r=await runCancel(adminUser(),{bookingId:x.bookingId,reason:"changed plans",feeAction:"charge"},"admin");expect(r).toMatchObject({success:true,paidPaise:20000,feePaise:hours===48?0:10000,refundPaise:hours===48?20000:10000,manualRefund:false});expect(mockProvider.initiateRefundCallCount).toBe(1);expect((await db.collection(COLLECTIONS.bookings()).doc(x.bookingId).get()).data()?.refundStatus).toBe("processed")});it("advance wrong booking binding refuses before cancellation/refund",async()=>{const x=await seed({method:"razorpay_payment_link"});await db.collection(COLLECTIONS.bookings()).doc(x.bookingId).update({advancePaymentId:x.payId});await db.collection(COLLECTIONS.payments()).doc(x.payId).update({bookingId:"wrong"});await expect(runCancel(adminUser(),{bookingId:x.bookingId,reason:"changed plans",feeAction:"charge"},"admin")).rejects.toMatchObject({code:"failed-precondition"});expect(mockProvider.initiateRefundCallCount).toBe(0);expect((await db.collection(COLLECTIONS.bookings()).doc(x.bookingId).get()).data()?.status).toBe("CONFIRMED")})});

it("advance reachable via job and booking deduplicates, concurrent cancels refund once",async()=>{const x=await seed({method:"razorpay_payment_link",amount:100000,scheduledInHrs:48});await db.collection(COLLECTIONS.bookings()).doc(x.bookingId).update({advancePaymentId:x.payId});const outcomes=await Promise.allSettled([runCancel(adminUser(),{bookingId:x.bookingId,reason:"changed plans",feeAction:"charge"},"admin"),runCancel(adminUser(),{bookingId:x.bookingId,reason:"changed plans",feeAction:"charge"},"admin")]);expect(outcomes.some(outcome=>outcome.status==="fulfilled")).toBe(true);expect(mockProvider.initiateRefundCallCount).toBe(1)});
it.each(["tenantId","studioId"])("advance mismatched %s refuses without money or booking effect",async field=>{const x=await seed({method:"razorpay_payment_link"});await db.collection(COLLECTIONS.bookings()).doc(x.bookingId).update({advancePaymentId:x.payId});await db.collection(COLLECTIONS.payments()).doc(x.payId).update({[field]:"wrong"});await expect(runCancel(adminUser(),{bookingId:x.bookingId,reason:"changed plans",feeAction:"charge"},"admin")).rejects.toMatchObject({code:"failed-precondition"});expect(mockProvider.initiateRefundCallCount).toBe(0);expect((await db.collection(COLLECTIONS.bookings()).doc(x.bookingId).get()).data()?.status).toBe("CONFIRMED")});
it('booking-target advance stays refundable after job creation without rewriting payment jobId',async()=>{const x=await seed({method:'razorpay_payment_link',amount:100000,scheduledInHrs:48});await db.collection(COLLECTIONS.invoices()).doc(x.invId).delete();await db.collection(COLLECTIONS.bookings()).doc(x.bookingId).update({advancePaymentId:x.payId,payMode:'studio'});await db.collection(COLLECTIONS.payments()).doc(x.payId).update({targetType:'booking',jobId:null,invoiceId:null,amount:20000});const r=await runCancel(adminUser(),{bookingId:x.bookingId,reason:'changed plans',feeAction:'charge'},'admin');expect(r).toMatchObject({success:true,paidPaise:20000,refundPaise:20000,manualRefund:false});expect(mockProvider.initiateRefundCallCount).toBe(1);expect((await db.collection(COLLECTIONS.jobs()).doc(x.jobId).get()).data()?.status).toBe('CANCELLED')});
it('advance refund never exceeds captured amount when late bigger fee exceeds advance',async()=>{const x=await seed({method:'razorpay_payment_link',amount:100000,scheduledInHrs:2});await db.collection(COLLECTIONS.jobs()).doc(x.jobId).delete();await db.collection(COLLECTIONS.invoices()).doc(x.invId).delete();await db.collection(COLLECTIONS.bookings()).doc(x.bookingId).update({advancePaymentId:x.payId,cancelCategories:['ppf'],totalAmount:100000});await db.collection(COLLECTIONS.payments()).doc(x.payId).update({targetType:'booking',jobId:null,invoiceId:null,amount:15000});const r=await runCancel(adminUser(),{bookingId:x.bookingId,reason:'changed plans',feeAction:'charge'},'admin');expect(r).toMatchObject({success:true,paidPaise:15000,feePaise:15000,refundPaise:0});expect(mockProvider.initiateRefundCallCount).toBe(0)});

it('legacy staff/admin endpoint studio cancel waives fee, explicit Admin charge preserves customer late policy',async()=>{const {cancelBooking}=await import('../../functions/booking/cancelBooking.js');const x=await seed({method:'razorpay_payment_link',amount:100000,scheduledInHrs:2});await db.collection(COLLECTIONS.bookings()).doc(x.bookingId).update({advancePaymentId:x.payId});const r=await cancelBooking.run({auth:adminAuth(),data:{bookingId:x.bookingId,reason:'Studio cannot provide service'}}as never)as any;expect(r).toMatchObject({feePaise:0,refundPaise:100000});expect(mockProvider.initiateRefundCallCount).toBe(1)});
it.each([48,2])('customer cancellation applies existing early/late rule on booking-target advance, hours=%s',async hours=>{const x=await seed({method:'razorpay_payment_link',amount:100000,scheduledInHrs:hours});await db.collection(COLLECTIONS.jobs()).doc(x.jobId).delete();await db.collection(COLLECTIONS.invoices()).doc(x.invId).delete();await db.collection(COLLECTIONS.bookings()).doc(x.bookingId).update({advancePaymentId:x.payId});await db.collection(COLLECTIONS.payments()).doc(x.payId).update({jobId:null,targetType:'booking',invoiceId:null,amount:20000});const user={uid:'c1',claims:{role:'customer',tenantId:'t1',studioId:null}}as never;const r=await runCancel(user,{bookingId:x.bookingId,reason:'Customer changed plans',feeAction:'charge'},'customer');expect(r).toMatchObject({feePaise:hours===48?0:10000,refundPaise:hours===48?20000:10000});expect(mockProvider.initiateRefundCallCount).toBe(1)});
