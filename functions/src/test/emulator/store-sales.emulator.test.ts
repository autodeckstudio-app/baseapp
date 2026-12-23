// Counter sales, bills, refunds, exchanges, uncollected orders and fitting, against the owner's money rules of 23 Dec 2026.
import { it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { placeStoreOrder, updateStoreOrder, listStoreOrders, saveStoreProduct, saveStoreSettings } from "../../functions/store/store.js";
import { createCounterSale, exchangeStoreItem, refundStoreOrder, linkStoreOrderToJob } from "../../functions/store/counter.js";
import { recordInventoryTxn } from "../../functions/inventory/recordInventoryTxn.js";
import { updateInventoryItem } from "../../functions/inventory/updateInventoryItem.js";
import { initiateRefund } from "../../functions/payment/initiateRefund.js";
import { voidInvoice } from "../../functions/invoice/voidInvoice.js";
import { advanceJobStatus } from "../../functions/job/advanceJobStatus.js";
import { cancelUncollectedStoreOrders } from "../../lib/store-uncollected.js";
import { readReceivedPayments, readRefundsPaid } from "../../lib/payment-money.js";
import { buildNotification } from "../../lib/notification-events.js";

const db = getFirestore();
const STUDIO = "studio-ahmedabad";
beforeAll(() => { if (!process.env["FIRESTORE_EMULATOR_HOST"] || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw new Error("demo emulator required"); });
beforeEach(() => vi.stubEnv("STORE_RELEASE_ENABLED", "true"));
afterEach(() => vi.unstubAllEnvs());

let n = 0;
type Auth = { uid: string; token: { role: string; tenantId: string; studioId: string | null } };
const call = (fn: { run: (r: never) => Promise<unknown> }, data: unknown, a: Auth) => fn.run({ data, auth: a } as never) as Promise<any>;
const key = () => `sale-key-${Date.now()}-${n++}`.padEnd(24, "x");
const cash = { method: "cash" };
const today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const get = async (col: string, id: string) => (await db.collection(col).doc(id).get()).data() as any;
const shelf = async (productId: string, variantId: string) => {
  const i = await get("inventoryItems", `store_${productId}__${variantId}`);
  return [i.stockQty, i.heldQty];
};
/** The stock lines must always add up to the count. */
const ledgerSum = async (productId: string, variantId: string) =>
  (await db.collection("inventoryTxns").where("itemId", "==", `store_${productId}__${variantId}`).get()).docs.reduce((s, d) => s + d.data()["qtyDelta"], 0);

async function setup() {
  const tenantId = `sale-t-${Date.now()}-${n++}`;
  const uid = `sale-c-${n++}-${Date.now()}`;
  await db.collection("customers").doc(uid).set({ id: uid, tenantId, authUid: uid, name: "Store Buyer", phone: "+919800000999", createdAt: new Date().toISOString() });
  const as = (role: string, studioId: string | null): Auth => ({ uid: role === "customer" ? uid : `sale-${role}-${tenantId}`, token: { role, tenantId, studioId } });
  const admin = as("admin", null);
  const add = async (name: string, pricePaise: number, stock: number, more: object = {}) =>
    (await call(saveStoreProduct, { name, department: "Clothing", blurb: "", pricePaise, active: true, variants: [{ id: "one", label: "One size", openingStock: stock }], ...more }, admin)).product.id as string;
  const tee = await add("AutoDeck tee", 99900, 5), cap = await add("AutoDeck cap", 49900, 5), jacket = await add("AutoDeck jacket", 249900, 5);
  const kit = await add("Ambient light kit", 650000, 2, { department: "Mods", fittedAtStudio: true });
  await call(saveStoreSettings, { open: true, deliveryPaise: 9900 }, admin);
  return { tenantId, uid, admin, staff: as("studio", STUDIO), customer: as("customer", null), tee, cap, jacket, kit };
}
type S = Awaited<ReturnType<typeof setup>>;
const line = (productId: string, quantity = 1) => ({ productId, variantId: "one", quantity });
const sell = async (s: S, lines: object[], more: object = {}, pay: object | null = cash) => (await call(createCounterSale, { lines, ...(pay ? { payment: pay } : {}), clientKey: key(), ...more }, s.admin)).order;
const order = async (s: S, lines: object[], more: object = {}) => (await call(placeStoreOrder, { lines, fulfilment: "collect", clientKey: key(), ...more }, s.customer)).order;
const step = (s: S, orderId: string, status: string, more: object = {}) => call(updateStoreOrder, { orderId, status, ...more }, s.admin);
const refund = (s: S, orderId: string, reason: string, lines?: object[], clientKey = key()) => call(refundStoreOrder, { orderId, reason, note: "Checked at the counter", ...(lines ? { lines } : {}), clientKey }, s.admin);
const money = async (s: S) => ({
  in: (await readReceivedPayments(db, s.tenantId, STUDIO, today())).reduce((t, p) => t + p.amount, 0),
  out: (await readRefundsPaid(db, s.tenantId, STUDIO, today())).reduce((t, r) => t + r.amountPaise, 0),
});

it("sells at the counter once per key: payment, numbered bill, stock and a discount with its reason", async () => {
  const s = await setup();
  const req = { lines: [line(s.tee, 2), line(s.cap)], buyerName: "Walk-in", discountPaise: 9999, discountReason: "Friend of the studio", payment: { method: "upi_manual", reference: "UPI 1" }, clientKey: key() };
  const o = (await call(createCounterSale, req, s.admin)).order;
  expect((await call(createCounterSale, req, s.admin)).order.id).toBe(o.id);
  expect(o).toMatchObject({ status: "completed", paid: true, channel: "counter", subtotalPaise: 249700, discountPaise: 9999, totalPaise: 239701 });
  expect(o.lines.reduce((t: number, l: any) => t + l.discountPaise, 0)).toBe(9999);
  expect(await shelf(s.tee, "one")).toEqual([3, 0]);
  expect(await ledgerSum(s.tee, "one")).toBe(3);
  const bill = await get("invoices", o.invoiceId);
  expect(bill).toMatchObject({ jobId: null, vehicleId: null, customerId: null, storeOrderId: o.id, status: "issued", total: 239701, tax: 0, discount: 9999, customerSnapshot: { name: "Walk-in" } });
  expect(bill.subtotal - bill.discount + bill.tax).toBe(bill.total);
  expect(await get("payments", bill.paymentId)).toMatchObject({ targetType: "store", storeOrderId: o.id, status: "completed", amount: 239701, method: "upi_manual", studioId: STUDIO });
  expect(await money(s)).toEqual({ in: 239701, out: 0 });

  await expect(sell(s, [line(s.tee)], { discountPaise: 100 })).rejects.toThrow();
  await expect(sell(s, [line(s.tee)], { discountPaise: 99901, discountReason: "Too much" })).rejects.toThrow(/more than the price/);
  await expect(sell(s, [line(s.tee, 4)])).rejects.toThrow(/sold out/);
  await expect(sell(s, [line(s.tee)], {}, null)).rejects.toThrow(/how the customer paid/);
  await expect(call(createCounterSale, { ...req, clientKey: key() }, s.staff)).rejects.toThrow();
  const gift = await sell(s, [line(s.tee)], { discountPaise: 99900, discountReason: "Prize" }, null);
  expect(gift).toMatchObject({ totalPaise: 0, paid: true });
});

it("the floor takes cash only, and goods leave only when paid", async () => {
  const s = await setup();
  const o = await order(s, [line(s.tee)], { fulfilment: "deliver", address: "12 Satellite Road, Ahmedabad", giftNote: "Happy birthday" });
  expect(o.giftNote).toBe("Happy birthday");
  await step(s, o.id, "packed"); await step(s, o.id, "out_for_delivery");
  await expect(step(s, o.id, "completed")).rejects.toThrow(/payment/);
  await expect(call(updateStoreOrder, { orderId: o.id, payment: { method: "upi_manual" } }, s.staff)).rejects.toThrow(/Only the office/);
  const done = (await call(updateStoreOrder, { orderId: o.id, status: "completed", payment: cash }, s.staff)).order;
  expect(done).toMatchObject({ status: "completed", paid: true, totalPaise: 109800 });
  expect((await get("invoices", done.invoiceId)).lineItems.map((l: any) => l.description)).toEqual(["AutoDeck tee (One size)", "Delivery"]);
  await expect(call(updateStoreOrder, { orderId: o.id, payment: cash }, s.admin)).rejects.toThrow(/already paid/);
  expect(await money(s)).toEqual({ in: 109800, out: 0 });
});

it("refunds a faulty item once, by part, and keeps bill, payment and day totals in step", async () => {
  const s = await setup();
  const o = await sell(s, [line(s.tee, 2), line(s.cap)], { discountPaise: 10001, discountReason: "Two tees" });
  const k = key();
  const first = (await refund(s, o.id, "faulty", [line(s.tee)], k)).order;
  expect((await refund(s, o.id, "faulty", [line(s.tee)], k)).order.refundedPaise).toBe(first.refundedPaise);
  expect(await shelf(s.tee, "one")).toEqual([3, 0]); // a faulty item is not sold again
  expect(await get("invoices", o.invoiceId)).toMatchObject({ status: "issued", refundedPaise: first.refundedPaise });
  expect(await money(s)).toEqual({ in: o.totalPaise, out: first.refundedPaise });
  await expect(refund(s, o.id, "faulty", [line(s.tee, 2)])).rejects.toThrow(/that many/);
  const all = (await refund(s, o.id, "wrong_item", [line(s.tee), line(s.cap)])).order;
  expect(all.refundedPaise).toBe(o.totalPaise); // every paisa, no more
  expect(await shelf(s.tee, "one")).toEqual([4, 0]); // a wrong one goes back on the shelf
  expect(await ledgerSum(s.tee, "one")).toBe(4);
  const pay = await get("payments", `pay_${o.id}`);
  expect(pay).toMatchObject({ status: "refunded", refundAmount: o.totalPaise });
  expect((await get("invoices", o.invoiceId)).status).toBe("void");
  expect(await money(s)).toEqual({ in: o.totalPaise, out: o.totalPaise });
  await expect(call(refundStoreOrder, { orderId: o.id, reason: "faulty", note: "No", lines: [line(s.cap)], clientKey: key() }, s.staff)).rejects.toThrow();
});

it("a paid order that is not supplied is refunded whole, with delivery, and frees its stock", async () => {
  const s = await setup();
  const o = await order(s, [line(s.tee)], { fulfilment: "deliver", address: "12 Satellite Road, Ahmedabad" });
  await expect(refund(s, o.id, "not_supplied")).rejects.toThrow(/No money/);
  await call(updateStoreOrder, { orderId: o.id, payment: cash }, s.admin);
  await expect(step(s, o.id, "cancelled")).rejects.toThrow(/refunds it/);
  await expect(refund(s, o.id, "faulty", [line(s.tee)])).rejects.toThrow();
  const back = (await refund(s, o.id, "not_supplied")).order;
  expect(back).toMatchObject({ status: "cancelled", refundedPaise: 109800 });
  expect(await shelf(s.tee, "one")).toEqual([5, 0]);
  await expect(refund(s, o.id, "not_supplied")).rejects.toThrow(/cancelled/);
});

it("exchanges an unused item within 7 days for the same price or more, and a later refund returns both payments", async () => {
  const s = await setup();
  const o = await sell(s, [line(s.tee, 2)]);
  const swap = (lines: object[], more: object = {}) => call(exchangeStoreItem, { orderId: o.id, ...line(s.tee), unused: true, lines, clientKey: key(), ...more }, s.admin);
  await expect(swap([line(s.cap)])).rejects.toThrow(/same price or more/);
  await expect(swap([line(s.jacket)])).rejects.toThrow(/how the customer paid/);
  await expect(swap([line(s.jacket)], { unused: false, payment: cash })).rejects.toThrow();
  await expect(swap([line(s.kit)], { payment: cash })).rejects.toThrow(/new sale/);
  const x = (await swap([line(s.jacket)], { payment: cash })).order;
  expect(x).toMatchObject({ totalPaise: 150000, exchangeOf: { orderId: o.id, creditPaise: 99900 } });
  const saved = await get("storeOrders", o.id);
  expect(saved.lines[0].exchangedQty).toBe(1);
  expect(x.exchangeUntil).toBe(saved.exchangeUntil); // the days do not start again
  expect(await shelf(s.tee, "one")).toEqual([4, 0]);
  expect(await shelf(s.jacket, "one")).toEqual([4, 0]);
  const bill = await get("invoices", x.invoiceId);
  expect(bill).toMatchObject({ total: 150000, discount: 99900 });
  expect(bill.subtotal - bill.discount + bill.tax).toBe(bill.total);

  const same = (await swap([line(s.tee)])).order; // size swap: nothing to pay
  expect(same).toMatchObject({ totalPaise: 0, paid: true });
  expect((await get("storeOrders", same.id)).paymentId).toBeNull();
  await expect(swap([line(s.tee)])).rejects.toThrow(/that many/);

  const back = (await refund(s, x.id, "faulty", [line(s.jacket)])).order;
  expect(back.refundedPaise).toBe(249900);
  expect(await get("payments", `pay_${x.id}`)).toMatchObject({ status: "refunded", refundAmount: 150000 });
  expect(await get("payments", `pay_${o.id}`)).toMatchObject({ status: "partially_refunded", refundAmount: 99900 });
  expect(await money(s)).toEqual({ in: 199800 + 150000, out: 249900 });

  await db.collection("storeOrders").doc(same.id).update({ exchangeUntil: new Date(Date.now() - 1000).toISOString() });
  await expect(call(exchangeStoreItem, { orderId: same.id, ...line(s.tee), unused: true, lines: [line(s.tee)], clientKey: key() }, s.admin)).rejects.toThrow(/7 days/);
});

it("cancels an unpaid order 7 days after it was ready, frees the stock and tells the customer; paid ones stay", async () => {
  const s = await setup();
  const o = await order(s, [line(s.tee, 2)]), paid = await order(s, [line(s.cap)]);
  for (const id of [o.id, paid.id]) { await step(s, id, "packed"); await step(s, id, "ready"); }
  await call(updateStoreOrder, { orderId: paid.id, payment: cash }, s.admin);
  await cancelUncollectedStoreOrders(db, Date.now() + 6.9 * 86_400_000);
  expect((await get("storeOrders", o.id)).status).toBe("ready");
  await cancelUncollectedStoreOrders(db, Date.now() + 7.1 * 86_400_000);
  expect((await get("storeOrders", o.id)).status).toBe("cancelled");
  expect((await get("storeOrders", paid.id)).status).toBe("ready");
  expect(await shelf(s.tee, "one")).toEqual([5, 0]);
  const log = (await db.collection("auditLog").where("entityId", "==", o.id).get()).docs.map((d) => d.data()).find((l) => l["performedBy"] === "system")!;
  expect(await buildNotification(db, log as never)).toMatchObject({ userId: s.uid, body: expect.stringMatching(/not collected in 7 days/) });
});

it("a fitted part is linked to the customer's visit and paid before work starts", async () => {
  const s = await setup();
  const o = await order(s, [line(s.kit)]);
  const job = async (customerId: string, status: string) => {
    const id = `job-${key()}`, now = new Date().toISOString();
    await db.collection("jobs").doc(id).set({ id, tenantId: s.tenantId, studioId: STUDIO, customerId, vehicleId: "v", bookingId: null, status, statusHistory: [], updatedAt: now, createdAt: now, estimatedEndAt: new Date(Date.now() + 9e6).toISOString() });
    return id;
  };
  const link = (jobId: string | null, orderId = o.id) => call(linkStoreOrderToJob, { orderId, jobId }, s.staff);
  await expect(link(await job("someone-else", "VEHICLE_RECEIVED"))).rejects.toThrow(/another customer/);
  await expect(link(await job(s.uid, "DELIVERED"))).rejects.toThrow(/over/);
  await expect(link(await job(s.uid, "IN_PROGRESS"))).rejects.toThrow(/payment/);
  const j = await job(s.uid, "VEHICLE_RECEIVED");
  await link(j);
  expect((await get("jobs", j)).storeOrderIds).toEqual([o.id]);
  let run = 0;
  const start = async () => call(advanceJobStatus, { jobId: j, operationId: `op-store-${run++}-${Date.now()}`, expectedStatus: "VEHICLE_RECEIVED", expectedUpdatedAt: (await get("jobs", j)).updatedAt }, s.staff);
  await expect(start()).rejects.toThrow(new RegExp(`payment for order ${o.number}`));
  await step(s, o.id, "packed"); await step(s, o.id, "ready");
  await expect(step(s, o.id, "completed", { payment: cash })).rejects.toThrow(/not started/);
  await call(updateStoreOrder, { orderId: o.id, payment: cash }, s.staff);
  expect((await start()).newStatus).toBe("IN_PROGRESS");
  expect((await step(s, o.id, "completed")).order.status).toBe("completed");
  expect(await shelf(s.kit, "one")).toEqual([1, 0]);
  await expect(call(exchangeStoreItem, { orderId: o.id, ...line(s.kit), unused: true, lines: [line(s.kit)], clientKey: key() }, s.admin)).rejects.toThrow(/fitted/);

  const counter = await sell(s, [line(s.kit)], { customerId: s.uid });
  expect(counter).toMatchObject({ status: "ready", paid: true, exchangeUntil: null });
  expect(await shelf(s.kit, "one")).toEqual([1, 1]);
  await link(j, counter.id); await link(null, counter.id);
  expect((await get("jobs", j)).storeOrderIds).toEqual([o.id]);
});

it("store stock stays right from every side: codes, counts, removal, other money screens", async () => {
  const s = await setup();
  const item = `store_${s.tee}__one`;
  await order(s, [line(s.tee, 4)]);
  await expect(call(recordInventoryTxn, { itemId: item, type: "USAGE", qtyDelta: -2 }, s.staff)).rejects.toThrow(/kept for customer/);
  await call(recordInventoryTxn, { itemId: item, type: "PURCHASE", qtyDelta: 10 }, s.admin);
  expect(await shelf(s.tee, "one")).toEqual([15, 4]);
  await expect(call(recordInventoryTxn, { itemId: item, type: "PURCHASE", qtyDelta: 1.5 }, s.admin)).rejects.toThrow(/whole/);
  await expect(call(updateInventoryItem, { itemId: item, active: false }, s.admin)).rejects.toThrow(/in Store/);
  await call(updateInventoryItem, { itemId: item, lowStockThreshold: 3 }, s.admin);
  const base = { productId: s.tee, name: "AutoDeck tee", department: "Clothing", blurb: "", pricePaise: 99900, active: true };
  await expect(call(saveStoreProduct, { ...base, variants: [{ id: "two", label: "Two" }] }, s.admin)).rejects.toThrow(/still has stock/);
  await call(saveStoreProduct, { ...base, variants: [{ id: "one", label: "One size", sku: "tee-1", barcode: "8901234567890" }] }, s.admin);
  expect(await get("inventoryItems", item)).toMatchObject({ stockQty: 15, heldQty: 4, lowStockThreshold: 3, sku: "TEE-1", barcode: "8901234567890" });
  await expect(call(saveStoreProduct, { ...base, productId: s.cap, name: "Cap", variants: [{ id: "one", label: "One size", barcode: "8901234567890" }] }, s.admin)).rejects.toThrow(/already used/);

  const o = await sell(s, [line(s.cap)]);
  await expect(call(initiateRefund, { paymentId: `pay_${o.id}`, reason: "Try the old way" }, s.admin)).rejects.toThrow(/from its order/);
  await expect(call(voidInvoice, { invoiceId: o.invoiceId, reason: "Try the old way" }, s.admin)).rejects.toThrow(/Refund the store order/);
  const { orders } = await call(listStoreOrders, {}, s.staff);
  expect(orders.map((x: any) => x.id)).toContain(o.id);
});
