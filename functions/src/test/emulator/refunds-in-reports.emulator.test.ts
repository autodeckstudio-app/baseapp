/**
 * TEST. A refund never erases the sale it came from. The sale stays on the day it was paid, the
 * refund counts on the day the money went back, and a cash refund comes out of that day's drawer.
 * Day close, the monthly report and the accountant view agree. Real Firestore emulator, fixtures only.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { dayAggregates } from "../../lib/dayAggregates.js";
import { istPeriod } from "../../lib/payment-money.js";
import { getOfficeReport } from "../../functions/office/getOfficeReport.js";
import { getAccountantMoney } from "../../functions/office/getAccountantMoney.js";

const db = getFirestore();
const T = "rr-tenant", S = "rr-studio";
const call = (fn: unknown, role: string, data: unknown) =>
  (fn as { run: (r: unknown) => Promise<Record<string, any>> }).run({ auth: { uid: "u", token: { role, tenantId: T, studioId: role === "studio" ? S : null }, rawToken: "x" }, data });
const pay = (id: string, extra: Record<string, unknown>) => db.collection("payments").doc(id).set({
  id, tenantId: T, studioId: S, currency: "INR", method: "cash", status: "completed", refundAmount: null, refundedAt: null,
  createdAt: "2026-10-05T05:00:00.000Z", completedAt: "2026-10-05T06:00:00.000Z", ...extra,
});

beforeAll(async () => {
  await db.collection("studioConfig").doc(S).set({ tenantId: T });
  await pay("rr-cash", { amount: 100_000, status: "refunded", refundAmount: 60_000, refundedAt: "2026-10-07T06:00:00.000Z" });
  await pay("rr-online", { amount: 2_000_000, method: "razorpay_payment_link", status: "partially_refunded", refundAmount: 80_000, refundedAt: "2026-11-02T06:00:00.000Z" });
  const row = (id: string, amountPaise: number, createdAt: string, paymentId = "rr-online") => db.collection("paymentRefunds").doc(id).set({ paymentId, amountPaise, createdAt, source: "outbox" });
  await row("rr-1", 50_000, "2026-10-07T07:00:00.000Z");
  await row("rr-2", 30_000, "2026-11-02T06:00:00.000Z");
  // Refunded before the ledger existed: the amount lives on the payment alone.
  await pay("rr-legacy", { amount: 40_000, method: "razorpay_payment_link", status: "refunded", refundAmount: 40_000, refundedAt: "2026-10-08T06:00:00.000Z" });
  // Another studio's refund, an open payment and a failed one never count.
  await pay("rr-other", { studioId: "rr-else", amount: 70_000, status: "refunded", refundAmount: 70_000, refundedAt: "2026-10-07T06:00:00.000Z" });
  await pay("rr-pending", { amount: 99_000, status: "pending", completedAt: null });
  await pay("rr-failed", { amount: 99_000, status: "failed" });
  // Part-paid counter receipts returned after a cancelled combined booking.
  await db.collection("combinedManualReturns").doc("rr-c").set({ tenantId: T, studioId: S, entryKey: "receipts_cash", method: "cash", amountPaise: 5_000, returnedAt: "2026-10-07T08:00:00.000Z" });
  // The same kind of return tied to a payment is already on that payment.
  await db.collection("combinedManualReturns").doc("rr-d").set({ tenantId: T, studioId: S, entryKey: "payment_x", method: "cash", amountPaise: 60_000, returnedAt: "2026-10-07T06:00:00.000Z" });
});

describe("refunds in reports", () => {
  it("the sale day keeps the full sale", async () => {
    expect(await dayAggregates(T, S, "2026-10-05")).toMatchObject({
      totalRevenuePaise: 2_140_000, cashPaise: 100_000, razorpayPaise: 2_040_000, paymentCount: 3, refundsPaidPaise: 0, expectedCashPaise: 100_000,
    });
  });
  it("the refund day shows the refund and takes cash refunds out of the drawer", async () => {
    expect(await dayAggregates(T, S, "2026-10-07")).toMatchObject({
      totalRevenuePaise: 0, refundsPaidPaise: 115_000, cashRefundsPaidPaise: 65_000, refundsPaidCount: 3, expectedCashPaise: -65_000,
    });
  });
  it("two part refunds stay in their own months, and net falls by what was paid back", async () => {
    expect(await call(getOfficeReport, "admin", { studioId: S, month: "2026-10" })).toMatchObject({ totalRevenuePaise: 2_140_000, refundsPaidPaise: 155_000, netPaise: 1_985_000 });
    expect(await call(getOfficeReport, "admin", { studioId: S, month: "2026-11" })).toMatchObject({ totalRevenuePaise: 0, refundsPaidPaise: 30_000, netPaise: -30_000 });
  });
  it("the accountant view agrees", async () => {
    const r = await call(getAccountantMoney, "admin", { studioId: S, month: "2026-10" });
    expect(r["report"]).toMatchObject({ totalReceiptsPaise: 2_140_000, refundsPaidPaise: 155_000, cashRefundsPaidPaise: 65_000 });
    expect(r["payments"]).toHaveLength(3);
  });
  it("Club plans and gifts carry no studio, but their money is in the drawer and the month", async () => {
    await pay("rr-club", { studioId: null, targetType: "membership", amount: 99_900, createdAt: "2026-08-05T05:00:00.000Z", completedAt: "2026-08-05T06:00:00.000Z" });
    await pay("rr-gift", { studioId: null, targetType: "gift", amount: 50_000, status: "refunded", refundAmount: 50_000, refundedAt: "2026-08-05T08:00:00.000Z", createdAt: "2026-08-05T05:00:00.000Z", completedAt: "2026-08-05T07:00:00.000Z" });
    await pay("rr-club-else", { tenantId: "rr-other-tenant", studioId: null, amount: 70_000, createdAt: "2026-08-05T05:00:00.000Z", completedAt: "2026-08-05T06:00:00.000Z" });
    expect(await dayAggregates(T, S, "2026-08-05")).toMatchObject({ totalRevenuePaise: 149_900, cashPaise: 149_900, paymentCount: 2, cashRefundsPaidPaise: 50_000, expectedCashPaise: 99_900 });
    expect(await call(getOfficeReport, "admin", { studioId: S, month: "2026-08" })).toMatchObject({ totalRevenuePaise: 149_900, refundsPaidPaise: 50_000, netPaise: 99_900 });
  });
  it("floor staff cannot read the studio's sales report", async () => {
    await expect(call(getOfficeReport, "studio", { studioId: S, month: "2026-10" })).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("counts cars by the studio's own calendar month", async () => {
    const job = (id: string, createdAt: string, status: string, changedAt: string, studioId = S) =>
      db.collection("jobs").doc(id).set({ id, tenantId: T, studioId, status, createdAt, updatedAt: "2026-12-01T00:00:00.000Z", statusHistory: [{ status, changedAt }] });
    await job("rr-j1", "2026-09-30T19:00:00.000Z", "DELIVERED", "2026-10-04T05:00:00.000Z"); // 1 Oct in India
    await job("rr-j2", "2026-10-31T19:00:00.000Z", "CANCELLED", "2026-10-31T19:00:00.000Z"); // 1 Nov in India
    await job("rr-j3", "2026-10-10T05:00:00.000Z", "DELIVERED", "2026-10-11T05:00:00.000Z", "rr-else");
    expect(await call(getOfficeReport, "admin", { studioId: S, month: "2026-10" })).toMatchObject({ jobsCreated: 1, jobsCompleted: 1, jobsCancelled: 0 });
  });
  it("uses India's day and month edges", () => {
    expect(istPeriod("2026-12")).toEqual({ from: "2026-11-30T18:30:00.000Z", to: "2026-12-31T18:30:00.000Z" });
    expect(istPeriod("2028-02-28")).toEqual({ from: "2028-02-27T18:30:00.000Z", to: "2028-02-28T18:30:00.000Z" });
  });
});
