/**
 * Rule C (packages/core/src/refund-policy.ts): a person-made refund above Rs 5,000 is reserved as
 * awaiting_second_approval, is never submitted by the outbox runner, and moves only when the
 * admin confirms it with a note (then it is submitted) or declines it (then it is released).
 * Mock provider only.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { Payment } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

process.env["USE_PAYMENT_MOCK"] = "true";

import { reserveRefund, runRefundOutbox, activeReservation, planReserveInTx } from "../../lib/refund-outbox.js";
import { MockPaymentProvider } from "../../lib/mock-payment-provider.js";
import { decideRefundRequest } from "../../functions/payment/decideRefundRequest.js";
import { initiateRefund } from "../../functions/payment/initiateRefund.js";

const db = getFirestore();
let seq = 0;
const uid = (p: string) => `${p}-${Date.now()}-${++seq}`;
const admin = (id: string) => ({ auth: { uid: id, token: { role: "admin", tenantId: "t1", studioId: null } }, rawRequest: {} as never, acceptsStreaming: false });
type Run = { run: (r: unknown) => Promise<Record<string, unknown>> };
const decide = (id: string, data: Record<string, unknown>) => (decideRefundRequest as unknown as Run).run({ ...admin(id), data });

function payment(amount: number): Payment {
  const now = new Date().toISOString();
  return {
    id: uid("pay"), tenantId: "t1", studioId: "s1", targetType: "job", jobId: uid("job"), bookingId: uid("b"),
    membershipId: null, customerId: "c1", amount, currency: "INR",
    method: "razorpay_payment_link", status: "completed", razorpayPaymentLinkId: "pl1",
    razorpayPaymentId: "rzp_pay_1", razorpayOrderId: null, razorpayRefundId: null, refundAmount: null,
    manualReference: null, recordedBy: null, invoiceId: null, providerEventId: null,
    completedAt: now, failedAt: null, cancelledAt: null, refundedAt: null, createdAt: now, updatedAt: now,
  };
}
async function seed(p: Payment) {
  await db.collection(COLLECTIONS.payments()).doc(p.id).set(p);
  await db.collection(COLLECTIONS.jobs()).doc(p.jobId!).set({ id: p.jobId, tenantId: p.tenantId, bookingId: p.bookingId, paymentStatus: "paid" });
  await db.collection(COLLECTIONS.bookings()).doc(p.bookingId!).set({ id: p.bookingId, tenantId: p.tenantId, paymentStatus: "paid" });
}
const status = async (id: string) => (await db.collection(COLLECTIONS.refundRequests()).doc(id).get()).data()?.["status"];

beforeEach(async () => {
  for (const col of [COLLECTIONS.payments(), COLLECTIONS.jobs(), COLLECTIONS.bookings(), COLLECTIONS.refundRequests(), COLLECTIONS.paymentEvents(), COLLECTIONS.paymentRefunds()]) {
    const snap = await db.collection(col).get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  }
});

describe("second confirmation for refunds above Rs 5,000", () => {
  it("Rs 5,000 exactly goes straight to reserved; above it waits and blocks a duplicate", async () => {
    const small = payment(500_000); await seed(small);
    const a = await reserveRefund(db, { payment: small, amountPaise: 500_000, reason: "at limit", createdBy: "admin-a" });
    expect(await status(a.requestId)).toBe("reserved");

    const big = payment(800_000); await seed(big);
    const b = await reserveRefund(db, { payment: big, amountPaise: 600_000, reason: "big", createdBy: "admin-a" });
    expect(await status(b.requestId)).toBe("awaiting_second_approval");
    expect((await activeReservation(db, big.id))?.id).toBe(b.requestId);
    await expect(reserveRefund(db, { payment: big, amountPaise: 100_000, reason: "second", createdBy: "admin-b" })).rejects.toThrow(/active refund request/);
  });

  it("the outbox runner never submits a refund that is waiting", async () => {
    const p = payment(800_000); await seed(p);
    const { requestId } = await reserveRefund(db, { payment: p, amountPaise: 800_000, reason: "big", createdBy: "admin-a" });
    await runRefundOutbox(db, new MockPaymentProvider(), { tenantId: "t1" });
    await runRefundOutbox(db, new MockPaymentProvider(), { requestId });
    expect(await status(requestId)).toBe("awaiting_second_approval");
  });

  it("system returns are not held", async () => {
    const p = payment(800_000); await seed(p);
    const { requestId } = await reserveRefund(db, { payment: p, amountPaise: 800_000, reason: "capture after cancel", createdBy: "system" });
    expect(await status(requestId)).toBe("reserved");
  });

  it("the admin confirms it with a note, it is submitted, and both steps are on record", async () => {
    const p = payment(800_000); await seed(p);
    const { requestId } = await reserveRefund(db, { payment: p, amountPaise: 800_000, reason: "big", createdBy: "admin-a" });
    await expect(decide("admin-a", { requestId, decision: "approve", note: "" })).rejects.toThrow();
    expect(await status(requestId)).toBe("awaiting_second_approval");
    const r = await decide("admin-a", { requestId, decision: "approve", note: "checked bill" });
    expect(r["decision"]).toBe("approve");
    const after = (await db.collection(COLLECTIONS.refundRequests()).doc(requestId).get()).data()!;
    expect(after["status"]).not.toBe("awaiting_second_approval");
    expect(after["secondApproval"]).toMatchObject({ decidedBy: "admin-a", decision: "approved" });
    const audit = await db.collection(COLLECTIONS.auditLog()).where("entityId", "==", requestId).get();
    expect(audit.docs.map((d) => d.data()["action"])).toContain("refund.second_approval_given");
    // Idempotent repeat by the same approver; a decline after approval is refused.
    expect((await decide("admin-a", { requestId, decision: "approve", note: "checked bill" }))["already"]).toBe(true);
    await expect(decide("admin-c", { requestId, decision: "decline", note: "late" })).rejects.toThrow(/no longer waiting/);
  });

  it("staff and customers cannot confirm it", async () => {
    const p = payment(800_000); await seed(p);
    const { requestId } = await reserveRefund(db, { payment: p, amountPaise: 800_000, reason: "big", createdBy: "admin-a" });
    for (const role of ["studio", "customer"]) {
      const who = { auth: { uid: `u-${role}`, token: { role, tenantId: "t1", studioId: "s1" } }, rawRequest: {} as never, acceptsStreaming: false };
      await expect((decideRefundRequest as unknown as Run).run({ ...who, data: { requestId, decision: "approve", note: "checked" } })).rejects.toMatchObject({ code: "permission-denied" });
    }
    expect(await status(requestId)).toBe("awaiting_second_approval");
  });

  it("a decline fails the request and frees the payment for a new refund", async () => {
    const p = payment(800_000); await seed(p);
    const { requestId } = await reserveRefund(db, { payment: p, amountPaise: 800_000, reason: "big", createdBy: "admin-a" });
    await decide("admin-b", { requestId, decision: "decline", note: "wrong booking" });
    expect(await status(requestId)).toBe("failed");
    expect(await activeReservation(db, p.id)).toBeNull();
    const again = await reserveRefund(db, { payment: p, amountPaise: 100_000, reason: "right amount", createdBy: "admin-b" });
    expect(await status(again.requestId)).toBe("reserved");
  });

  it("another tenant cannot decide it", async () => {
    const p = payment(800_000); await seed(p);
    const { requestId } = await reserveRefund(db, { payment: p, amountPaise: 800_000, reason: "big", createdBy: "admin-a" });
    const other = { auth: { uid: "admin-x", token: { role: "admin", tenantId: "t2", studioId: null } }, rawRequest: {} as never, acceptsStreaming: false };
    await expect((decideRefundRequest as unknown as Run).run({ ...other, data: { requestId, decision: "approve", note: "nope" } })).rejects.toThrow(/not found/);
  });

  it("a manual refund above Rs 5,000 from Payments waits instead of going to the provider", async () => {
    const p = payment(700_000); await seed(p);
    const r = await (initiateRefund as unknown as Run).run({ ...admin("admin-a"), data: { paymentId: p.id, reason: "goodwill" } });
    expect(r["awaitingSecondApproval"]).toBe(true);
    expect(await status(String(r["requestId"]))).toBe("awaiting_second_approval");
    const pay = (await db.collection(COLLECTIONS.payments()).doc(p.id).get()).data()!;
    expect(pay["refundAmount"] ?? null).toBeNull();
  });
  // Split visit (20% now, balance later): each payment gets its own request, but Rule C is
  // checked on the booking's whole return, so two shares under Rs 5,000 still need a second confirmation.
  async function splitVisit(advancePaise: number, balancePaise: number) {
    const adv = payment(advancePaise), bal = payment(balancePaise);
    bal.jobId = adv.jobId; bal.bookingId = adv.bookingId;
    await seed(adv); await db.collection(COLLECTIONS.payments()).doc(bal.id).set(bal);
    const entry = (p: Payment) => ({ key: `pay_${p.id}`, paymentId: p.id, method: "razorpay_payment_link", capturedPaise: p.amount, retainedPaise: 0, returnPaise: p.amount, returnedPaise: 0, requestId: null });
    const total = advancePaise + balancePaise;
    await db.collection(COLLECTIONS.bookings()).doc(adv.bookingId!).update({
      combinedPayment: { choice: "advance20", totalPaise: total },
      combinedReturn: { version: 2, kind: "cancellation", jobId: adv.jobId, paidPaise: total, feePaise: 0, refundPaise: total, entries: [entry(adv), entry(bal)], status: "awaiting_admin", reason: "cancel", createdAt: new Date().toISOString(), approvedBy: null, approvedAt: null },
    });
    const plan = (p: Payment) => db.runTransaction((tx) => planReserveInTx(tx, db, { payment: p, amountPaise: p.amount, reason: "cancel", createdBy: "admin-a", expectedBookingId: p.bookingId, expectedJobId: p.jobId, combinedAllocationApproval: { entryKey: `pay_${p.id}` } }));
    return { adv: await plan(adv), bal: await plan(bal) };
  }

  it("a split visit returning Rs 6,000 as Rs 1,200 + Rs 4,800 waits for a second confirmation on both shares", async () => {
    const r = await splitVisit(120_000, 480_000);
    expect(r.adv.ok && r.adv.request.status).toBe("awaiting_second_approval");
    expect(r.bal.ok && r.bal.request.status).toBe("awaiting_second_approval");
    expect(r.bal.ok && r.bal.request.amountPaise).toBe(480_000);
  });

  it("a split visit returning exactly Rs 5,000 in total goes straight to reserved", async () => {
    const r = await splitVisit(100_000, 400_000);
    expect(r.adv.ok && r.adv.request.status).toBe("reserved");
    expect(r.bal.ok && r.bal.request.status).toBe("reserved");
  });
});
