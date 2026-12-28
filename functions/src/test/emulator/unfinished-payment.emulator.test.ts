// Online payments nobody finished: money that came is saved, the rest is cleared, and money that lands later still counts.
import { beforeAll, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { Payment } from "@autodeck/core";
process.env["USE_PAYMENT_MOCK"] = "true";
import { clearPayment } from "../../functions/payment/clearPayment.js";
import { createGiftPurchase } from "../../lib/gift-purchase.js";
import { MockPaymentProvider } from "../../lib/mock-payment-provider.js";
import { processProviderEvent } from "../../lib/razorpay-webhook.js";
import { clearUnfinishedPayments, settleUnfinished } from "../../lib/unfinished-payment.js";

const db = getFirestore(), tenantId = "unfinished", now = Date.now(), ago = (h: number) => new Date(now - h * 3600_000).toISOString();
beforeAll(() => { if (!process.env["FIRESTORE_EMULATOR_HOST"] || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw new Error("demo emulator required"); });
const user = (role = "admin") => ({ uid: "owner", phone: null, email: null, displayName: "Owner", claims: { role, tenantId, studioId: null } }) as never;
const pay = async (id: string) => (await db.collection("payments").doc(id).get()).data() as Payment;
const doc = async (c: string, id: string) => (await db.collection(c).doc(id).get()).data();
let n = 0;
async function gift(hours = 30) {
  const uid = `unfinished-${now}-${n++}`;
  const g = await createGiftPurchase(db, { uid, claims: { role: "customer", tenantId, studioId: null }, phone: null, email: null, displayName: null } as never, uid, 90000);
  await db.collection("payments").doc(g.paymentId).update({ razorpayOrderId: `order-${uid}`, createdAt: ago(hours), updatedAt: ago(hours) });
  return { ...g, orderId: `order-${uid}` };
}
async function plain(more: Record<string, unknown>) {
  const id = `unfinished-pay-${now}-${n++}`;
  await db.collection("payments").doc(id).set({ id, tenantId, customerId: "c", amount: 50000, currency: "INR", status: "pending", method: "razorpay_payment_link", razorpayOrderId: `order-${id}`, createdAt: ago(30), updatedAt: ago(30), ...more });
  return id;
}
const attempt = (id: string, status: string, amount = 90000) => [{ id: `pay_${id}`, status, amount, currency: "INR" }];

it("a gift nobody paid is cleared, and money that lands later still turns the gift on", async () => {
  const g = await gift(), provider = new MockPaymentProvider();
  expect(await settleUnfinished(db, await pay(g.paymentId), { user: user(), provider })).toBe("closed");
  expect((await pay(g.paymentId)).status).toBe("cancelled");
  expect((await db.collection("auditLog").where("entityId", "==", g.paymentId).where("action", "==", "payment.cancelled").get()).size).toBe(1);
  const { outcome } = await processProviderEvent(db, { eventType: "payment.captured", providerEventId: `late-${g.paymentId}`, providerPaymentId: `pay_${g.paymentId}`, providerPaymentLinkId: null, providerRefundId: null, providerOrderId: g.orderId, referenceId: g.paymentId, amount: 90000, currency: "INR" } as never);
  expect(outcome).toBe("completed");
  expect((await pay(g.paymentId)).status).toBe("completed");
  expect((await doc("gifts", g.giftId))?.["status"]).toBe("ACTIVE");
});
it("money Razorpay already has is saved as paid, once", async () => {
  const g = await gift(), provider = new MockPaymentProvider();
  provider.orderPayments.set(g.orderId, [...attempt("x", "failed"), ...attempt(g.paymentId, "captured")]);
  expect(await settleUnfinished(db, await pay(g.paymentId), { user: user(), provider })).toBe("paid");
  expect((await doc("gifts", g.giftId))?.["status"]).toBe("ACTIVE");
  expect(await settleUnfinished(db, await pay(g.paymentId), { user: user(), provider })).toBe("done");
});
it("someone paying right now, or money on its way, is left alone", async () => {
  const provider = new MockPaymentProvider(), fresh = await gift(0), going = await gift();
  provider.orderPayments.set(going.orderId, attempt(going.paymentId, "authorized"));
  expect(await settleUnfinished(db, await pay(fresh.paymentId), { user: user(), provider })).toBe("waiting");
  expect(await settleUnfinished(db, await pay(going.paymentId), { user: user(), provider })).toBe("waiting");
  expect([(await pay(fresh.paymentId)).status, (await pay(going.paymentId)).status]).toEqual(["pending", "pending"]);
});
it("Razorpay not answering changes nothing", async () => {
  const g = await gift(), provider = new MockPaymentProvider();
  provider.listOrderPayments = async () => { throw new Error("timeout"); };
  await expect(settleUnfinished(db, await pay(g.paymentId), { user: user(), provider })).rejects.toThrow("timeout");
  expect((await pay(g.paymentId)).status).toBe("pending");
});
it("the hourly check clears old ones, keeps a visit that is still on, and only looks at a Club plan", async () => {
  const at = `${now}-${n++}`;
  await db.collection("bookings").doc(`on-${at}`).set({ id: `on-${at}`, tenantId, status: "CONFIRMED" });
  await db.collection("bookings").doc(`off-${at}`).set({ id: `off-${at}`, tenantId, status: "CANCELLED" });
  const on = await plain({ bookingId: `on-${at}` }), off = await plain({ bookingId: `off-${at}` }), club = await plain({ membershipId: `m-${at}` });
  const today = (await gift(5)).paymentId, old = (await gift()).paymentId;
  await clearUnfinishedPayments(db, now, new MockPaymentProvider());
  expect(await Promise.all([on, off, club, today, old].map(async (id) => (await pay(id)).status))).toEqual(["pending", "cancelled", "pending", "pending", "cancelled"]);
});
it("a UPI payment that never came is cleared, and the Club plan waiting for it ends", async () => {
  const m = `m-upi-${now}-${n++}`;
  await db.collection("memberships").doc(m).set({ id: m, tenantId, customerId: "c", status: "pending", createdAt: ago(1), updatedAt: ago(1) });
  const id = await plain({ method: "upi_manual", razorpayOrderId: null, membershipId: m, createdAt: ago(1), updatedAt: ago(1) });
  const ask = (role: string, tenant = tenantId) => clearPayment.run({ data: { paymentId: id }, auth: { uid: "owner", token: { role, tenantId: tenant, studioId: null } } } as never);
  await expect(ask("studio")).rejects.toMatchObject({ code: "permission-denied" });
  await expect(ask("customer")).rejects.toMatchObject({ code: "permission-denied" });
  await expect(ask("admin", "another")).rejects.toMatchObject({ code: "not-found" });
  expect(await ask("admin")).toEqual({ result: "closed" });
  expect((await doc("memberships", m))?.["status"]).toBe("cancelled");
});
