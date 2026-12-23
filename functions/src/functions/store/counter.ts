// The counter: sales without an app order, exchanges, refunds, and linking a part to the visit that fits it.
// Admin only, except the link, which the floor also sets. Money rules are the owner's of 23 Dec 2026 (see packages/core/src/store.ts).
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { randomInt } from "node:crypto";
import {
  FIRST_STUDIO_ID, STORE_PRICE_ERROR_TEXT, STORE_REFUND_REASON_TEXT, priceStoreBag, spreadStoreDiscount, storeExchangeProblem, storeLineQtyLeft, storeLineValuePaise, storeOrderNeedsFitting,
} from "@autodeck/core";
import type { Customer, ServiceJob, StoreOrder, StoreOrderLine, StoreRefund } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { createCounterSaleSchema, exchangeStoreItemSchema, linkStoreOrderToJobSchema, refundStoreOrderSchema } from "../../schemas/store.js";
import { StockBook } from "../../lib/store-stock.js";
import { readStoreMoneyTrail, settleStoreOrder, writeStoreRefund } from "../../lib/store-money.js";
import { handedOver, nextStoreNumber, orderView, readForSale, requireStoreRelease, storeOrderId } from "./store.js";

const opts = { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() } as const;
const COUNTER = { open: true, deliveryPaise: -1 };

function counterOrder(o: Pick<StoreOrder, "id" | "tenantId" | "number" | "customerId" | "lines" | "subtotalPaise" | "totalPaise" | "status"> & Partial<StoreOrder>, now: string): StoreOrder {
  return {
    studioId: FIRST_STUDIO_ID, channel: "counter", discountPaise: 0, discountReason: null, deliveryPaise: 0, fulfilment: "collect", address: null,
    fittingDay: null, note: null, paid: false, collectionCode: String(randomInt(1000, 10000)), history: [{ status: o.status, at: now }], createdAt: now, updatedAt: now, ...o,
  };
}

/** Sell over the counter: price on the server, take the money, give the goods. A part to be fitted stays held until it is on the car. */
export const createCounterSale = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  requireStoreRelease();
  const data = validate(createCounterSaleSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "store.admin");
  const db = getFirestore();
  const tenantId = user.claims.tenantId;
  const discountPaise = data.discountPaise ?? 0;
  const ref = db.collection(COLLECTIONS.storeOrders()).doc(storeOrderId(`counter:${tenantId}`, data.clientKey));
  const order = await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists) return existing.data() as StoreOrder;
    if (data.customerId) {
      const c = (await tx.get(db.collection(COLLECTIONS.customers()).doc(data.customerId))).data() as (Customer & { deletedAt?: string | null }) | undefined;
      if (!c || c.tenantId !== tenantId || c.deletedAt) throw new HttpsError("not-found", "Customer not found.");
    }
    const { products, stock } = await readForSale(tx, db, tenantId, data.lines);
    const priced = priceStoreBag(products, COUNTER, data.lines, "collect");
    if (!priced.ok) throw new HttpsError("failed-precondition", STORE_PRICE_ERROR_TEXT[priced.code]);
    if (discountPaise > priced.subtotalPaise) throw new HttpsError("invalid-argument", "The discount is more than the price.");
    const { number, take } = await nextStoreNumber(tx, db, tenantId);
    const now = new Date().toISOString();
    const fitting = storeOrderNeedsFitting(priced);
    const sale = counterOrder({
      id: ref.id, tenantId, number, customerId: data.customerId ?? null,
      buyerName: data.customerId ? null : data.buyerName || null, buyerPhone: data.customerId ? null : data.buyerPhone || null,
      lines: spreadStoreDiscount(priced.lines, discountPaise), subtotalPaise: priced.subtotalPaise,
      discountPaise, discountReason: discountPaise > 0 ? data.discountReason ?? null : null,
      totalPaise: priced.subtotalPaise - discountPaise, status: fitting ? "ready" : "completed",
    }, now);
    const o: StoreOrder = { ...sale, ...(await settleStoreOrder(tx, db, user, sale, data.payment ?? null, now)), ...(fitting ? {} : handedOver(now)) };
    for (const l of o.lines) { if (fitting) stock.hold(l, l.quantity); else stock.sell(l, l.quantity, false); }
    stock.write(tx, db, { orderId: o.id, note: o.number, uid: user.uid, now });
    take();
    tx.create(ref, o);
    writeAuditLog(tx, {
      action: "store.counter_sale", entityType: "StoreOrder", entityId: o.id, user, studioId: o.studioId,
      after: { number, totalPaise: o.totalPaise, discountPaise: o.discountPaise, discountReason: o.discountReason, lines: o.lines.length }, metadata: { customerId: o.customerId },
    });
    return o;
  });
  return { order: orderView(order) };
});

const sameLine = (a: { productId: string; variantId: string }) => (b: { productId: string; variantId: string }) => a.productId === b.productId && a.variantId === b.variantId;

/**
 * Swap an unused item within 7 days. What was paid for it counts towards the new items, which must cost
 * the same or more, because an exchange gives no money back; the customer pays any difference.
 */
export const exchangeStoreItem = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  requireStoreRelease();
  const data = validate(exchangeStoreItemSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "store.admin");
  const db = getFirestore();
  const col = db.collection(COLLECTIONS.storeOrders());
  const ref = col.doc(storeOrderId(`exchange:${data.orderId}`, data.clientKey));
  const order = await db.runTransaction(async (tx) => {
    const [existing, fromSnap] = await Promise.all([tx.get(ref), tx.get(col.doc(data.orderId))]);
    const from = fromSnap.data() as StoreOrder | undefined;
    if (!from) throw new HttpsError("not-found", "Order not found.");
    assertTenant(user, from.tenantId);
    if (existing.exists) return existing.data() as StoreOrder;
    const line = from.lines.find(sameLine(data));
    if (!line) throw new HttpsError("not-found", "That item is not on this order.");
    const problem = storeExchangeProblem(from, line, data.quantity, Date.now());
    if (problem) throw new HttpsError("failed-precondition", problem);

    const { products, stock } = await readForSale(tx, db, from.tenantId, [...data.lines, data]);
    const priced = priceStoreBag(products, COUNTER, data.lines, "collect");
    if (!priced.ok) throw new HttpsError("failed-precondition", STORE_PRICE_ERROR_TEXT[priced.code]);
    if (storeOrderNeedsFitting(priced)) throw new HttpsError("failed-precondition", "Sell a fitted part as a new sale, not an exchange.");
    const creditPaise = storeLineValuePaise(line, data.quantity);
    if (priced.subtotalPaise < creditPaise) throw new HttpsError("failed-precondition", "Choose items of the same price or more. An exchange gives no money back.");
    const { number, take } = await nextStoreNumber(tx, db, from.tenantId);
    const now = new Date().toISOString();
    const sale = counterOrder({
      id: ref.id, tenantId: from.tenantId, number, customerId: from.customerId, buyerName: from.buyerName ?? null, buyerPhone: from.buyerPhone ?? null,
      lines: priced.lines, subtotalPaise: priced.subtotalPaise, exchangeOf: { orderId: from.id, number: from.number, creditPaise },
      totalPaise: priced.subtotalPaise - creditPaise, status: "completed",
    }, now);
    // The 7 days run from the first sale: an exchange does not start them again.
    const o: StoreOrder = { ...sale, ...(await settleStoreOrder(tx, db, user, sale, data.payment ?? null, now)), exchangeUntil: from.exchangeUntil ?? null };
    stock.takeBack(data, data.quantity);
    for (const l of o.lines) stock.sell(l, l.quantity, false);
    stock.write(tx, db, { orderId: o.id, note: `${o.number}, exchanged from ${from.number}`, uid: user.uid, now });
    take();
    tx.create(ref, o);
    tx.update(fromSnap.ref, { lines: from.lines.map((l) => (l === line ? { ...l, exchangedQty: (l.exchangedQty ?? 0) + data.quantity } : l)), updatedAt: now });
    writeAuditLog(tx, {
      action: "store.exchanged", entityType: "StoreOrder", entityId: o.id, user, studioId: o.studioId,
      before: { number: from.number, item: line.name, quantity: data.quantity, creditPaise }, after: { number, totalPaise: o.totalPaise }, metadata: { customerId: o.customerId },
    });
    return o;
  });
  return { order: orderView(order) };
});

/**
 * Money back. A faulty or wrong item is refunded in full whenever it is found, and delivery too once every item is
 * refunded. A paid order that was not supplied goes back whole and is cancelled. The admin records it after returning the money.
 */
export const refundStoreOrder = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  requireStoreRelease();
  const data = validate(refundStoreOrderSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "store.admin");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.storeOrders()).doc(data.orderId);
  const order = await db.runTransaction(async (tx) => {
    const o = (await tx.get(ref)).data() as StoreOrder | undefined;
    if (!o) throw new HttpsError("not-found", "Order not found.");
    assertTenant(user, o.tenantId);
    if (o.refunds?.some((r) => r.id === data.clientKey)) return o;
    const cancel = data.reason === "not_supplied";
    if (!o.paid) throw new HttpsError("failed-precondition", "No money was taken for this order.");
    if (o.status === "cancelled") throw new HttpsError("failed-precondition", "This order is cancelled.");
    if (cancel === (o.status === "completed")) throw new HttpsError("failed-precondition", cancel ? "The customer already has this order. Refund the faulty or wrong item instead." : "Hand the order over first, or refund it as not supplied.");

    const back = cancel ? o.lines.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity })) : data.lines!;
    if (new Set(back.map((b) => `${b.productId}:${b.variantId}`)).size !== back.length) throw new HttpsError("invalid-argument", "An item is listed twice.");
    let amountPaise = 0;
    for (const b of back) {
      const l = o.lines.find(sameLine(b));
      if (!l || b.quantity > storeLineQtyLeft(l)) throw new HttpsError("failed-precondition", "The customer does not have that many left to refund.");
      amountPaise += storeLineValuePaise(l, b.quantity);
    }
    const lines: StoreOrderLine[] = o.lines.map((l) => {
      const b = back.find(sameLine(l));
      return b ? { ...l, refundedQty: (l.refundedQty ?? 0) + b.quantity } : l;
    });
    if (lines.every((l) => (l.refundedQty ?? 0) === l.quantity)) amountPaise += o.deliveryPaise;

    const trail = amountPaise > 0 ? await readStoreMoneyTrail(tx, db, o) : [];
    // A faulty item is not sold again. A wrong one goes back on the shelf; an order not supplied never left it.
    const stock = data.reason === "faulty" ? null : await StockBook.read(tx, db, o.tenantId, back);
    const now = new Date().toISOString();
    for (const b of stock ? back : []) { if (cancel) stock!.release(b, b.quantity); else stock!.takeBack(b, b.quantity); }
    stock?.write(tx, db, { orderId: o.id, note: o.number, uid: user.uid, now });
    const why = `${STORE_REFUND_REASON_TEXT[data.reason]}: ${data.note}`;
    if (amountPaise > 0) writeStoreRefund(tx, db, user, trail, amountPaise, { id: data.clientKey, why, now, number: o.number });
    const refund: StoreRefund = { id: data.clientKey, at: now, amountPaise, reason: data.reason, note: data.note, lines: back };
    const next: StoreOrder = {
      ...o, lines, refundedPaise: (o.refundedPaise ?? 0) + amountPaise, refunds: [...(o.refunds ?? []), refund],
      ...(cancel ? { status: "cancelled" as const, history: [...o.history, { status: "cancelled" as const, at: now }] } : {}), updatedAt: now,
    };
    tx.set(ref, next);
    writeAuditLog(tx, {
      action: "store.refunded", entityType: "StoreOrder", entityId: o.id, user, studioId: o.studioId,
      before: { status: o.status, refundedPaise: o.refundedPaise ?? 0 }, after: { status: next.status, refundedPaise: next.refundedPaise, amountPaise, reason: why },
      metadata: { number: o.number, customerId: o.customerId },
    });
    return next;
  });
  return { order: orderView(order) };
});

/** Say which visit fits the part. The same customer's car, before the visit ends; an unpaid part cannot join work already started. */
export const linkStoreOrderToJob = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  requireStoreRelease();
  const data = validate(linkStoreOrderToJobSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "store.admin");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.storeOrders()).doc(data.orderId);
  const jobs = db.collection(COLLECTIONS.jobs());
  const order = await db.runTransaction(async (tx) => {
    const o = (await tx.get(ref)).data() as StoreOrder | undefined;
    if (!o) throw new HttpsError("not-found", "Order not found.");
    assertTenant(user, o.tenantId);
    if (!storeOrderNeedsFitting(o)) throw new HttpsError("failed-precondition", "Nothing on this order is fitted at the studio.");
    if (o.status === "completed" || o.status === "cancelled") throw new HttpsError("failed-precondition", "This order is closed.");
    const old = o.fittingJobId ?? null;
    if (old === data.jobId) return o;
    const [oldJob, newJob] = await Promise.all([old ? tx.get(jobs.doc(old)) : null, data.jobId ? tx.get(jobs.doc(data.jobId)) : null]);
    if (newJob) {
      const job = newJob.data() as ServiceJob | undefined;
      if (!job || job.tenantId !== o.tenantId) throw new HttpsError("not-found", "Visit not found.");
      if (o.customerId && job.customerId !== o.customerId) throw new HttpsError("failed-precondition", "That visit belongs to another customer.");
      if (["DELIVERED", "CANCELLED"].includes(job.status)) throw new HttpsError("failed-precondition", "That visit is over.");
      if (!o.paid && ["IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"].includes(job.status)) throw new HttpsError("failed-precondition", `Take the payment for order ${o.number} first. Work on this car has started.`);
    }
    const now = new Date().toISOString();
    if (oldJob?.exists) tx.update(oldJob.ref, { storeOrderIds: FieldValue.arrayRemove(o.id) });
    if (newJob) tx.update(newJob.ref, { storeOrderIds: FieldValue.arrayUnion(o.id) });
    const next: StoreOrder = { ...o, fittingJobId: data.jobId, updatedAt: now };
    tx.set(ref, next);
    writeAuditLog(tx, {
      action: "store.job_linked", entityType: "StoreOrder", entityId: o.id, user, studioId: o.studioId,
      before: { jobId: old }, after: { jobId: data.jobId }, metadata: { number: o.number, customerId: o.customerId },
    });
    return next;
  });
  return { order: orderView(order) };
});
