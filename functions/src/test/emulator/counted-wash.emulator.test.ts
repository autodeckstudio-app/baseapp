/** "Today's wash counts": one wash, one plan, and never a cheaper total. */
import { describe, expect, it, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { MEMBERSHIP_PENDING_EXPIRY_HOURS, type Membership, type Payment, type ServiceJob } from "@autodeck/core";

process.env["USE_PAYMENT_MOCK"] = "true";
import { purchaseMembership } from "../../functions/membership/purchaseMembership.js";
import { createWalkinMembership } from "../../functions/membership/createWalkinMembership.js";
import { confirmMembershipPayment } from "../../functions/membership/confirmMembershipPayment.js";
import { cancelMembership } from "../../functions/membership/cancelMembership.js";
import { initiateRefund } from "../../functions/payment/initiateRefund.js";
import { reserveRefund } from "../../lib/refund-outbox.js";
import { sweepStalePendingMemberships } from "../../lib/expiry-sweeps.js";
import { COUNTED_WASH_OVER, COUNTED_WASH_REFUND } from "../../lib/counted-wash.js";

const db = getFirestore(), T = "counted-wash";
let n = 0;
const id = (p: string) => `${p}-${Date.now()}-${++n}`;
const as = (role: string, uid: string) => ({ uid, token: { role, tenantId: T, studioId: role === "studio" ? "s" : null }, rawToken: "t" });
const run = (fn: unknown, data: unknown, auth: unknown) => (fn as { run: (r: never) => Promise<Record<string, unknown>> }).run({ data, auth } as never);
const now = () => new Date().toISOString();

async function washDone(customerId: string, over: Record<string, unknown> = {}, paise = 60000) {
  const jobId = id("job"), payId = id("pay");
  await db.doc(`customers/${customerId}`).set({ id: customerId, authUid: customerId, tenantId: T, deletedAt: null }, { merge: true });
  await db.doc(`jobs/${jobId}`).set({
    id: jobId, tenantId: T, studioId: "s", customerId, vehicleId: "v", bookingId: null, serviceId: "svc-wash-regular", status: "DELIVERED", paymentStatus: "paid", statusHistory: [], sealedAt: now(), totalAmount: paise, additionalWorkDelta: 0,
    priceBreakdown: { vehicleCategory: "sedan", basePrice: paise, scopeAdjustment: 0, addOns: [], subtotal: paise, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0, taxRatePercent: 0, taxDescription: "", tax: 0, total: paise, currency: "INR" }, ...over,
  });
  await db.doc(`payments/${payId}`).set({ id: payId, tenantId: T, studioId: "s", targetType: "job", jobId, bookingId: null, membershipId: null, customerId, amount: paise, currency: "INR", method: "cash", status: "completed", refundAmount: null, invoiceId: null, createdAt: now() });
  return { jobId, payId };
}
const buy = (c: string, jobId: string, toPayPaise = 30000, method = "cash") => run(purchaseMembership, { planId: "p-starter", method, idempotencyKey: id("k"), countWash: { jobId, toPayPaise } }, as("customer", c));
const plan = async (m: unknown) => (await db.doc(`memberships/${m}`).get()).data() as Membership;
const pay = async (p: unknown) => (await db.doc(`payments/${p}`).get()).data() as Payment;
const job = async (j: string) => (await db.doc(`jobs/${j}`).get()).data() as ServiceJob;

describe("today's wash counts towards a plan", () => {
  beforeAll(async () => {
    await db.doc("membershipPlans/p-starter").set({ id: "p-starter", tenantId: T, tier: "starter", name: "Starter", priceInPaise: 90000, includedWashes: 2, discountPercent: 0, washServiceIds: ["svc-wash-regular"], active: true, createdAt: now(), updatedAt: now() });
  });

  it("the customer pays the rest, and that wash is the first of the plan", async () => {
    const c = id("c"), { jobId } = await washDone(c), r = await buy(c, jobId);
    expect((await pay(r["paymentId"])).amount).toBe(30000);
    expect(await plan(r["membershipId"])).toMatchObject({ status: "pending", washesTotal: 2, washesUsed: 1, countedWash: { jobId, paise: 60000, endsWithDay: true } });
    expect((await job(jobId)).clubCountedOn).toBe(r["membershipId"]);
    await run(confirmMembershipPayment, { membershipId: r["membershipId"], method: "cash" }, as("studio", "st"));
    expect((await plan(r["membershipId"])).status).toBe("active");
  });

  it("refuses a wrong price, someone else's wash, and yesterday's wash", async () => {
    const c = id("c"), other = id("c"), { jobId } = await washDone(c), old = await washDone(c, { sealedAt: new Date(Date.now() - 26 * 3600_000).toISOString() });
    await washDone(other);
    await expect(buy(c, jobId, 10000)).rejects.toThrow(COUNTED_WASH_OVER);
    await expect(buy(other, jobId)).rejects.toThrow("not found");
    await expect(buy(c, old.jobId)).rejects.toThrow(COUNTED_WASH_OVER);
    expect((await job(jobId)).clubCountedOn).toBeUndefined();
  });

  it("one wash counts for one plan, even after that plan was paid and refunded", async () => {
    const c = id("c"), { jobId } = await washDone(c);
    const sold = await run(createWalkinMembership, { customerId: c, planId: "p-starter", method: "cash", countWash: { jobId, toPayPaise: 30000 } }, as("studio", "st"));
    expect(await plan(sold["membershipId"])).toMatchObject({ status: "active", washesUsed: 1 });
    await run(cancelMembership, { membershipId: sold["membershipId"], reason: "test" }, as("admin", "ad"));
    await expect(buy(c, jobId)).rejects.toThrow(COUNTED_WASH_OVER);
  });

  it("two purchases at the same moment cannot share one wash", async () => {
    const c = id("c"), { jobId } = await washDone(c);
    const both = await Promise.allSettled([buy(c, jobId), run(createWalkinMembership, { customerId: c, planId: "p-starter", method: "cash", countWash: { jobId, toPayPaise: 30000 } }, as("studio", "st"))]);
    expect(both.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });

  it("the wash cannot be refunded on its own while the plan is alive, by either refund path", async () => {
    const c = id("c"), { jobId, payId } = await washDone(c);
    const sold = await run(createWalkinMembership, { customerId: c, planId: "p-starter", method: "cash", countWash: { jobId, toPayPaise: 30000 } }, as("studio", "st"));
    await expect(run(initiateRefund, { paymentId: payId, reason: "asked" }, as("admin", "ad"))).rejects.toThrow(COUNTED_WASH_REFUND);
    await expect(reserveRefund(db, { payment: await pay(payId), amountPaise: 60000, reason: "asked", createdBy: "ad" })).rejects.toThrow(COUNTED_WASH_REFUND);
    await run(initiateRefund, { paymentId: sold["paymentId"], reason: "asked" }, as("admin", "ad"));
    expect((await plan(sold["membershipId"])).status).toBe("cancelled");
    await run(initiateRefund, { paymentId: payId, reason: "asked" }, as("admin", "ad"));
    expect((await pay(payId)).status).toBe("refunded");
  });

  it("a wash whose money is already going back does not count", async () => {
    const c = id("c"), { jobId, payId } = await washDone(c);
    await db.doc(`refundRequests/active_${payId}`).set({ paymentId: payId, requestId: "x", createdAt: now() });
    await expect(buy(c, jobId)).rejects.toThrow(COUNTED_WASH_OVER);
  });

  it("an app request not paid that day ends, and a cancelled request gives the wash back the same day", async () => {
    const c = id("c"), { jobId } = await washDone(c), r = await buy(c, jobId);
    await run(cancelMembership, { membershipId: r["membershipId"], reason: "changed plan" }, as("admin", "ad"));
    expect((await job(jobId)).clubCountedOn).toBeUndefined();
    const again = await buy(c, jobId);
    await db.doc(`memberships/${again["membershipId"]}`).update({ "countedWash.day": "2026-01-01" });
    const c2 = id("c"), w2 = await washDone(c2);
    const upi = await run(createWalkinMembership, { customerId: c2, planId: "p-starter", method: "upi_manual", countWash: { jobId: w2.jobId, toPayPaise: 30000 } }, as("studio", "st"));
    await db.doc(`memberships/${upi["membershipId"]}`).update({ "countedWash.day": "2026-01-01" });
    expect(MEMBERSHIP_PENDING_EXPIRY_HOURS).toBeGreaterThan(24);
    await sweepStalePendingMemberships(db, { tenantId: T });
    expect((await plan(again["membershipId"])).status).toBe("cancelled");
    expect((await pay(again["paymentId"])).status).toBe("cancelled");
    expect((await plan(upi["membershipId"])).status).toBe("pending"); // paid by UPI at the desk, waiting for the office to see it
  });
});
