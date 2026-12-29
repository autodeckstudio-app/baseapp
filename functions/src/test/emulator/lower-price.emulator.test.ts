// The admin gives a better price than the one billed (owner, 29 Dec 2026): it works for any car that is not paid yet, an
// unpaid request for the old price closes by itself, and money that did come is never lost.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { ApprovalRequest, Invoice, Payment, ServiceJob } from "@autodeck/core";
import { MockPaymentProvider } from "../../lib/mock-payment-provider.js";

const h = vi.hoisted(() => ({ provider: null as unknown }));
vi.mock("../../lib/razorpay-provider.js", () => ({ getPaymentProvider: () => h.provider }));
import { createApproval } from "../../functions/approval/createApproval.js";
import { setJobPrices } from "../../functions/job/setJobPrices.js";
import { initiatePayment } from "../../functions/payment/initiatePayment.js";
import { recordManualPayment } from "../../functions/payment/recordManualPayment.js";
import { setPayLater } from "../../functions/job/setPayLater.js";
import { recordOfflineReceipt } from "../../functions/payment/recordOfflineReceipt.js";
import { stageFixture } from "./stage-fixture.js";
import { freezeConsultQuoteApproval } from "../../lib/consult-approval-binding.js";

const provider = new MockPaymentProvider(); h.provider = provider;
const db = getFirestore(), T = `lower-${Date.now()}`, S = `s-${T}`;
const admin = { uid: `a-${T}`, token: { role: "admin", tenantId: T, studioId: null } }, team = { uid: `t-${T}`, token: { role: "studio", tenantId: T, studioId: S } };
const get = async <X,>(col: string, id: string) => (await db.collection(col).doc(id).get()).data() as X;
const job = (id: string) => get<ServiceJob>("jobs", id);
const paysOf = async (jobId: string) => (await db.collection("payments").where("jobId", "==", jobId).get()).docs.map((d) => d.data() as Payment);
let n = 0;

beforeAll(async () => {
  await db.collection("services").doc(`svc-${T}`).set({ id: `svc-${T}`, tenantId: T, name: "Ceramic Coat", category: "ceramic", basePrice: 2_000_000, active: true, priceOnRequest: false });
  await db.collection("customers").doc(`c-${T}`).set({ id: `c-${T}`, tenantId: T, authUid: `u-${T}`, name: "Fixture", phone: "+910000000000", deletedAt: null });
  await db.collection("vehicles").doc(`v-${T}`).set({ id: `v-${T}`, tenantId: T, ownerId: `c-${T}`, registrationNumber: "SYNTHETIC", make: "Fixture", model: "Fixture", deletedAt: null });
});

/** A ₹20,000 car that is ready and not paid. `agreed`: the customer said yes to that price in the app. */
async function car(o: { agreed?: boolean; status?: string } = {}) {
  const id = `${T}-${++n}`, bookingId = `b-${id}`, now = new Date().toISOString();
  const priceBreakdown = { vehicleCategory: "suv", basePrice: 2_000_000, scopeAdjustment: 0, addOns: [], subtotal: 2_000_000, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0, taxRatePercent: 0, taxDescription: "", tax: 0, total: 2_000_000, currency: "INR" };
  const who = { tenantId: T, studioId: S, customerId: `c-${T}`, vehicleId: `v-${T}`, serviceId: `svc-${T}`, priceBreakdown, totalAmount: 2_000_000, paymentStatus: "unpaid", createdAt: now, updatedAt: now };
  await db.collection("jobs").doc(id).set({ id, ...who, bookingId, status: o.status ?? "READY_FOR_DELIVERY", statusHistory: [], additionalWorkDelta: 0 });
  await db.collection("bookings").doc(bookingId).set({ id: bookingId, ...who, status: "ACTIVE", membershipDiscountApplied: false });
  if (o.agreed) {
    const yes = freezeConsultQuoteApproval({ version: 1, bookingId, jobId: id, tenantId: T, customerId: `c-${T}`, quotedTotalPaise: 2_000_000, pickupFeePaise: 0, dropFeePaise: 0, quotedAt: now }, `c-${T}`, now);
    await db.collection("consultQuoteApprovals").doc(yes.quoteHash).set(yes);
    await db.collection("bookings").doc(bookingId).update({ priceOnRequest: true, quoteStatus: "approved", consultQuoteApproval: { quoteHash: yes.quoteHash } });
  }
  return id;
}
const lower = (jobId: string, lessPaise = 500_000, auth: object = admin) => createApproval.run({ auth, data: { jobId, lessPaise } } as never);
const cash = (jobId: string) => recordManualPayment.run({ auth: team, data: { jobId, method: "cash" } } as never);
/** Razorpay names no order on a link until somebody opens it. */
async function link(jobId: string) {
  const { paymentId } = await initiatePayment.run({ auth: team, data: { jobId, method: "razorpay_payment_link" } } as never) as unknown as { paymentId: string };
  await db.collection("payments").doc(paymentId).update({ razorpayOrderId: null });
  return paymentId;
}
const billsOf = async (jobId: string) => (await db.collection("invoices").where("jobId", "==", jobId).get()).docs.map((d) => d.data() as Invoice);
const billed = async (jobId: string) => (await db.collection("invoices").where("jobId", "==", jobId).get()).docs.map((d) => d.get("total"));

describe("a better price after the bill was sent", () => {
  it("the old link closes by itself, and they pay the new price on one bill", async () => {
    const id = await car(), old = await link(id);
    expect(await lower(id)).toMatchObject({ asked: false, lessPaise: 500_000, refundPaise: 0 });
    expect(await get("payments", old)).toMatchObject({ status: "cancelled", paymentUrl: null, amount: 2_000_000 });
    expect(provider.cancelledLinkCalls).toContain(`mock_plink_${old}`);
    expect(await job(id)).toMatchObject({ totalAmount: 1_500_000, paymentStatus: "unpaid", status: "READY_FOR_DELIVERY" });
    expect(await get("payments", await link(id))).toMatchObject({ amount: 1_500_000, status: "pending" });
    await lower(id, 100_000);
    await cash(id);
    expect((await paysOf(id)).filter((p) => p.status === "completed").map((p) => p.amount)).toEqual([1_400_000]);
    expect(await billed(id)).toEqual([1_400_000]);
  });

  it("a price they agreed to in the app can go down too, and the lower price is what they pay", async () => {
    const id = await car({ agreed: true });
    await lower(id);
    expect(await job(id)).toMatchObject({ totalAmount: 1_500_000 });
    expect(await get("payments", await link(id))).toMatchObject({ amount: 1_500_000 });
    await lower(id, 100_000);
    await cash(id);
    expect(await billed(id)).toEqual([1_400_000]);
  });

  it("a car that went home without paying can still get it; a paid or cancelled one cannot", async () => {
    const home = await car({ status: "DELIVERED" });
    await lower(home);
    expect((await job(home)).totalAmount).toBe(1_500_000);
    await cash(home);
    await expect(lower(home)).rejects.toThrow("Give money back from the payment");
    await expect(lower(await car({ status: "CANCELLED" }))).rejects.toThrow();
  });

  it("nothing changes while they pay, when the money came, or when they told us they paid", async () => {
    const paying = await car(), p = await link(paying);
    provider.cancelLinkOutcomes.set(`mock_plink_${p}`, "in_progress");
    await expect(lower(paying)).rejects.toThrow("paying the old price right now");

    const came = await car(), q = await link(came), order = `mock_order_${q}`;
    await db.collection("payments").doc(q).update({ razorpayOrderId: order, updatedAt: new Date(Date.now() - 3_600_000).toISOString() });
    provider.orderPayments.set(order, [{ id: `cap_${q}`, status: "captured", amount: 2_000_000, currency: "INR" }]);
    await expect(lower(came)).rejects.toThrow("saved as paid");
    expect(await job(came)).toMatchObject({ paymentStatus: "paid", totalAmount: 2_000_000 });

    const said = await car();
    await db.collection("payments").doc(`upi-${said}`).set({ id: `upi-${said}`, tenantId: T, studioId: S, customerId: `c-${T}`, jobId: said, bookingId: null, amount: 2_000_000, currency: "INR", method: "upi_manual", manualReference: "FIXTURE", status: "pending", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await expect(lower(said)).rejects.toThrow("told us they paid");
    for (const id of [paying, said]) expect((await job(id)).totalAmount).toBe(2_000_000);
  });

  it.each([["at once", [1_500_000]], ["in two parts", [1_000_000, 500_000]]])("a walk-in coating: lower price, pays later, goes home with its warranty, then pays %s", async (_how, parts) => {
    const id = await car();
    await db.collection("jobs").doc(id).update({ bookingId: null, isWalkIn: true, bayId: "" });
    await lower(id);
    expect(await setPayLater.run({ auth: admin, data: { jobId: id, allow: true } } as never)).toMatchObject({ payLater: true, duePaise: 1_500_000 });
    await stageFixture.run({ auth: admin, data: { jobId: id } });
    expect(await job(id)).toMatchObject({ status: "DELIVERED", paymentStatus: "unpaid", totalAmount: 1_500_000 });
    const cards = (await db.collection("warranties").where("jobId", "==", id).get()).docs.map((d) => d.data());
    expect(cards).toMatchObject([{ kind: "ceramic", area: "full_body", serviceName: "Ceramic Coat" }]);
    const work = await get<{ ledger: { lines: unknown[]; facts: unknown[] } }>("jobPerformedWork", id);
    expect([work.ledger.lines.length, work.ledger.facts.length]).toEqual([1, 1]);
    const [bill, ...more] = await billsOf(id);
    expect(more).toEqual([]);
    expect(bill).toMatchObject({ status: "issued", paymentId: null, total: 1_500_000, leftToPayPaise: 1_500_000 });
    expect((await job(id)).invoiceId).toBe(bill!.id);
    if (parts.length === 1) await cash(id);
    else for (const [i, receivedPaise] of parts.entries()) {
      await recordOfflineReceipt.run({ auth: team, data: { jobId: id, receiptKey: `part-${i}-${id}`, receivedPaise, method: "cash" } } as never);
      if (i === 0) expect((await billsOf(id))[0]).toMatchObject({ paymentId: null, leftToPayPaise: 500_000 });
    }
    expect(await job(id)).toMatchObject({ paymentStatus: "paid" });
    const [paid, ...extra] = await billsOf(id);
    expect(extra).toEqual([]);
    expect(paid).toMatchObject({ id: bill!.id, invoiceNumber: bill!.invoiceNumber, issuedAt: bill!.issuedAt, status: "issued", total: 1_500_000 });
    expect(paid!.paymentId).toBeTruthy();
    expect(paid!.leftToPayPaise).toBeUndefined();
  });

  it("a better price after handover cancels the unpaid bill and gives a new one, and a part payment carries over", async () => {
    const id = await car();
    await db.collection("jobs").doc(id).update({ bookingId: null, isWalkIn: true, bayId: "" });
    await setPayLater.run({ auth: admin, data: { jobId: id, allow: true } } as never);
    await stageFixture.run({ auth: admin, data: { jobId: id } });
    await recordOfflineReceipt.run({ auth: team, data: { jobId: id, receiptKey: `first-part-${id}`, receivedPaise: 800_000, method: "cash" } } as never);
    const first = (await billsOf(id))[0]!;
    await lower(id);
    const all = await billsOf(id), old = all.find((b) => b.id === first.id), live = all.find((b) => b.id !== first.id);
    expect(all).toHaveLength(2);
    expect(old).toMatchObject({ status: "void", voidedReason: "The price changed", total: 2_000_000 });
    expect(live).toMatchObject({ status: "issued", paymentId: null, total: 1_500_000, leftToPayPaise: 700_000 });
    expect(live!.invoiceNumber).not.toBe(first.invoiceNumber);
    expect((await job(id)).invoiceId).toBe(live!.id);
    await recordOfflineReceipt.run({ auth: team, data: { jobId: id, receiptKey: `last-part-${id}`, receivedPaise: 700_000, method: "cash" } } as never);
    expect((await billsOf(id)).find((b) => b.id === live!.id)!.paymentId).toBeTruthy();
    expect(await billsOf(id)).toHaveLength(2);
  });

  it("only the admin lowers it, the change is on record, and no reason is asked", async () => {
    const id = await car();
    await expect(lower(id, 500_000, team)).rejects.toThrow();
    await lower(id);
    const log = (await db.collection("auditLog").where("entityId", "==", id).get()).docs.map((d) => d.data()).find((l) => l["action"] === "job.price_overridden");
    expect(log).toMatchObject({ before: { totalAmount: 2_000_000 }, after: { totalAmount: 1_500_000 }, performedBy: admin.uid });
    const line = (await db.collection("approvals").where("jobId", "==", id).get()).docs[0]!.data() as ApprovalRequest;
    expect(line).toMatchObject({ status: "approved", priceImpact: -500_000, newTotal: 1_500_000 });
  });

  it("a higher price they said yes to also closes the old link, without a reason", async () => {
    const id = await car(), old = await link(id);
    await setJobPrices.run({ auth: admin, data: { jobId: id, mainPaise: 2_200_000 } } as never);
    expect(await get("payments", old)).toMatchObject({ status: "cancelled" });
    expect(await job(id)).toMatchObject({ totalAmount: 2_200_000, status: "READY_FOR_DELIVERY" });
  });
});
