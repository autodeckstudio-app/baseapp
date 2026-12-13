/** Daily refund guardrails: rule D overdue alert and the refund books check. Idempotent alerts only. */
import { describe, it, expect, beforeEach } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { alertOverdueRefunds, alertRefundBookMismatches } from "../../lib/refund-daily-checks.js";

const db = getFirestore();
beforeEach(async () => {
  for (const col of [COLLECTIONS.refundRequests(), COLLECTIONS.staffAlerts(), COLLECTIONS.payments(), COLLECTIONS.paymentRefunds()]) {
    const snap = await db.collection(col).get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  }
});
const req = (id: string, status: string, createdAt: string) => db.collection(COLLECTIONS.refundRequests()).doc(id).set({ id, tenantId: "t1", studioId: "s1", paymentId: `p_${id}`, bookingId: null, amountPaise: 10_000, status, createdAt });

describe("rule D overdue alert", () => {
  it("alerts once for a refund not started within 2 working days; started or fresh refunds are quiet", async () => {
    await req("rr_old_reserved", "reserved", "2026-12-10T04:30:00.000Z"); // Thu -> due end of Mon
    await req("rr_old_waiting", "awaiting_second_approval", "2026-12-10T04:30:00.000Z");
    await req("rr_old_sent", "submitted", "2026-12-10T04:30:00.000Z");
    await req("rr_fresh", "reserved", "2026-12-14T04:30:00.000Z");
    await db.collection(COLLECTIONS.refundRequests()).doc("active_p_x").set({ paymentId: "p_x", requestId: "rr_old_reserved", createdAt: "2026-12-01T00:00:00.000Z" });
    const now = "2026-12-15T06:00:00.000Z"; // Tue
    expect(await alertOverdueRefunds(db, now)).toMatchObject({ alerted: 2 });
    expect(await alertOverdueRefunds(db, now)).toMatchObject({ alerted: 0 });
    const ids = (await db.collection(COLLECTIONS.staffAlerts()).get()).docs.map((d) => d.id).sort();
    expect(ids).toEqual(["refund_overdue_rr_old_reserved", "refund_overdue_rr_old_waiting"]);
    const a = (await db.collection(COLLECTIONS.staffAlerts()).doc("refund_overdue_rr_old_reserved").get()).data()!;
    expect(a).toMatchObject({ kind: "refund_overdue", tenantId: "t1", studioId: "s1", paymentId: "p_rr_old_reserved" });
  });
});

describe("refund books check", () => {
  it("flags an online payment whose refunded amount differs from its ledger, once", async () => {
    await db.collection(COLLECTIONS.payments()).doc("ok").set({ tenantId: "t1", studioId: "s1", method: "razorpay_payment_link", refundAmount: 5_000 });
    await db.collection(COLLECTIONS.paymentRefunds()).doc("pr_ok_1").set({ paymentId: "ok", amountPaise: 5_000 });
    await db.collection(COLLECTIONS.payments()).doc("off").set({ tenantId: "t1", studioId: "s1", method: "razorpay_payment_link", refundAmount: 9_000 });
    await db.collection(COLLECTIONS.paymentRefunds()).doc("pr_off_1").set({ paymentId: "off", amountPaise: 5_000 });
    await db.collection(COLLECTIONS.payments()).doc("cash").set({ tenantId: "t1", studioId: "s1", method: "cash", refundAmount: 2_000 });
    expect(await alertRefundBookMismatches(db)).toEqual({ checked: 2, alerted: 1 });
    expect(await alertRefundBookMismatches(db)).toEqual({ checked: 2, alerted: 0 });
    const alerts = (await db.collection(COLLECTIONS.staffAlerts()).get()).docs.map((d) => d.data());
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ kind: "refund_books_mismatch", paymentId: "off", paymentRefundPaise: 9_000, ledgerRefundPaise: 5_000 });
  });
});
