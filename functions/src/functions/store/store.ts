// AutoDeck Store, first version (owner, 16 Dec 2026): customers order in the app and pay at the studio
// or on delivery. They collect at the studio for free, or have it delivered in Ahmedabad for the delivery
// charge the owner sets. Mods are fitted at the studio on a preferred day the studio then confirms.
//
// Customer: getStoreCatalogue, placeStoreOrder, listMyStoreOrders, cancelStoreOrder.
// Staff: listStoreOrders, listStoreProducts, updateStoreOrder (next step, mark paid). Admin: saveStoreProduct, saveStoreSettings.
// Every write is a function (rules deny clients) and is audit-logged. Prices and stock come from the server only.
import { createHash, randomInt } from "node:crypto";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { priceStoreBag, storeOrderNextSteps, customerCanCancelStoreOrder, STORE_PRICE_ERROR_TEXT } from "@autodeck/core";
import type { StoreOrder, StoreProduct, StoreSettings, StoreOrderStatus } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { storeReleaseEnabled } from "../../lib/release-gates.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import {
  placeStoreOrderSchema, storeOrderIdSchema, listStoreProductsSchema, updateStoreOrderSchema, saveStoreProductSchema, saveStoreSettingsSchema,
} from "../../schemas/store.js";

const opts = { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() } as const;
const STAFF = ["studio", "admin", "superadmin"] as const;
const DAY = 86_400_000;

const CLOSED: StoreSettings = { open: false, deliveryPaise: 0 };

function requireStoreRelease(): void {
  if (!storeReleaseEnabled()) throw new HttpsError("failed-precondition", "The store is not open yet.");
}

function settingsFrom(data: FirebaseFirestore.DocumentData | undefined): StoreSettings {
  if (!data) return CLOSED;
  const deliveryPaise = Number.isInteger(data["deliveryPaise"]) && data["deliveryPaise"] >= 0 ? data["deliveryPaise"] as number : -1;
  return { open: data["open"] === true, deliveryPaise };
}

/** What a customer may see of an item. Stock is shown only as "sold out" per size or colour. */
function productView(p: StoreProduct) {
  return {
    id: p.id, name: p.name, department: p.department, blurb: p.blurb, pricePaise: p.pricePaise,
    fittedAtStudio: p.fittedAtStudio === true, facts: p.facts ?? [],
    variants: p.variants.map((v) => ({ id: v.id, label: v.label, soldOut: v.stock <= 0 })),
  };
}

function orderView(o: StoreOrder) {
  return {
    id: o.id, number: o.number, lines: o.lines, subtotalPaise: o.subtotalPaise, deliveryPaise: o.deliveryPaise, totalPaise: o.totalPaise,
    fulfilment: o.fulfilment, address: o.address, fittingDay: o.fittingDay, note: o.note, status: o.status, paid: o.paid,
    collectionCode: o.collectionCode, history: o.history, createdAt: o.createdAt, updatedAt: o.updatedAt,
  };
}

async function tenantProducts(db: FirebaseFirestore.Firestore, tenantId: string): Promise<StoreProduct[]> {
  const snap = await db.collection(COLLECTIONS.storeProducts()).where("tenantId", "==", tenantId).get();
  return snap.docs.map((d) => ({ ...(d.data() as StoreProduct), id: d.id }));
}

/** The store for the app. Customers see items only while the store is open; staff always see them, to check before opening. */
export const getStoreCatalogue = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "customer", ...STAFF);
  if (!storeReleaseEnabled()) return { open: false, deliveryPaise: null, products: [] };
  await enforceRateLimit(subjectFrom(user), "store.read");
  const db = getFirestore();
  const tenantId = user.claims.tenantId;
  const settings = settingsFrom((await db.collection(COLLECTIONS.storeSettings()).doc(tenantId).get()).data());
  const staff = user.claims.role !== "customer";
  if (!settings.open && !staff) return { open: false, deliveryPaise: null, products: [] };
  const products = (await tenantProducts(db, tenantId))
    .filter((p) => p.active && Number.isInteger(p.pricePaise) && p.pricePaise > 0)
    .sort((a, b) => (a.sortOrder ?? 1000) - (b.sortOrder ?? 1000) || a.name.localeCompare(b.name));
  return { open: settings.open, deliveryPaise: settings.deliveryPaise >= 0 ? settings.deliveryPaise : null, products: products.map(productView) };
});

/** A preferred fitting day must be from tomorrow to 60 days ahead (India time). */
export function fittingDayAllowed(day: string, nowMs: number): boolean {
  const t = Date.parse(`${day}T00:00:00+05:30`);
  if (!Number.isFinite(t)) return false;
  const todayIst = Date.parse(new Date(nowMs + 5.5 * 3600_000).toISOString().slice(0, 10) + "T00:00:00+05:30");
  return t >= todayIst + DAY && t <= todayIst + 60 * DAY;
}

/** Order id from the customer and the app's retry key: the same tap retried gives the same order. */
export function storeOrderId(customerDocId: string, clientKey: string): string {
  return "so_" + createHash("sha256").update(`${customerDocId}:${clientKey}`).digest("hex").slice(0, 24);
}

export const placeStoreOrder = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "customer");
  requireStoreRelease();
  const data = validate(placeStoreOrderSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "store.order");
  const db = getFirestore();
  const tenantId = user.claims.tenantId;
  const customerId = await requireCustomerDocId(db, COLLECTIONS.customers(), tenantId, user.uid);
  if (data.fittingDay && !fittingDayAllowed(data.fittingDay, Date.now())) {
    throw new HttpsError("invalid-argument", "Pick a fitting day from tomorrow to 60 days ahead.");
  }
  const orderRef = db.collection(COLLECTIONS.storeOrders()).doc(storeOrderId(customerId, data.clientKey));
  const settingsRef = db.collection(COLLECTIONS.storeSettings()).doc(tenantId);
  const counterRef = db.collection(COLLECTIONS.storeCounters()).doc(tenantId);
  const productIds = [...new Set(data.lines.map((l) => l.productId))];
  const productRefs = productIds.map((pid) => db.collection(COLLECTIONS.storeProducts()).doc(pid));

  const order = await db.runTransaction(async (tx) => {
    const settings = settingsFrom((await tx.get(settingsRef)).data());
    if (!settings.open) throw new HttpsError("failed-precondition", "The store is not open yet.");
    const existing = await tx.get(orderRef);
    if (existing.exists) return existing.data() as StoreOrder;
    const snaps = await Promise.all(productRefs.map((r) => tx.get(r)));
    const products = snaps.filter((s) => s.exists).map((s) => ({ ...(s.data() as StoreProduct), id: s.id })).filter((p) => p.tenantId === tenantId);
    const priced = priceStoreBag(products, settings, data.lines, data.fulfilment);
    if (!priced.ok) throw new HttpsError("failed-precondition", STORE_PRICE_ERROR_TEXT[priced.code]);
    const hasFitting = priced.lines.some((l) => l.fittedAtStudio);
    const counter = await tx.get(counterRef);
    const next = (Number(counter.data()?.["last"]) || 1000) + 1;
    const now = new Date().toISOString();
    const o: StoreOrder = {
      id: orderRef.id, tenantId, customerId, number: `AD-S-${next}`,
      lines: priced.lines, subtotalPaise: priced.subtotalPaise, deliveryPaise: priced.deliveryPaise, totalPaise: priced.totalPaise,
      fulfilment: data.fulfilment, address: data.fulfilment === "deliver" ? data.address ?? null : null,
      fittingDay: hasFitting ? data.fittingDay ?? null : null, note: data.note || null,
      status: "placed", paid: false, collectionCode: String(randomInt(1000, 10000)),
      history: [{ status: "placed", at: now }], createdAt: now, updatedAt: now,
    };
    // Hold the stock now; a cancel gives it back.
    for (const p of products) {
      const variants = p.variants.map((v) => {
        const taken = priced.lines.filter((l) => l.productId === p.id && l.variantId === v.id).reduce((s, l) => s + l.quantity, 0);
        return taken ? { ...v, stock: v.stock - taken } : v;
      });
      tx.update(db.collection(COLLECTIONS.storeProducts()).doc(p.id), { variants, updatedAt: now });
    }
    tx.set(counterRef, { last: next, tenantId }, { merge: true });
    tx.create(orderRef, o);
    writeAuditLog(tx, {
      action: "store.order_placed", entityType: "StoreOrder", entityId: o.id, user, studioId: user.claims.studioId ?? null,
      after: { number: o.number, totalPaise: o.totalPaise, fulfilment: o.fulfilment, lines: o.lines.length },
      metadata: { customerId },
    });
    return o;
  });
  return { order: orderView(order) };
});

export const listMyStoreOrders = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "customer");
  requireStoreRelease();
  await enforceRateLimit(subjectFrom(user), "store.read");
  const db = getFirestore();
  const customerId = await requireCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  // Equality on one field only (no composite index); newest first, sorted here.
  const snap = await db.collection(COLLECTIONS.storeOrders()).where("customerId", "==", customerId).limit(200).get();
  const orders = snap.docs.map((d) => d.data() as StoreOrder).filter((o) => o.tenantId === user.claims.tenantId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50);
  return { orders: orders.map(orderView) };
});

function restoreStock(tx: FirebaseFirestore.Transaction, db: FirebaseFirestore.Firestore, o: StoreOrder, products: Map<string, StoreProduct>, now: string) {
  for (const [pid, p] of products) {
    const variants = p.variants.map((v) => {
      const back = o.lines.filter((l) => l.productId === pid && l.variantId === v.id).reduce((s, l) => s + l.quantity, 0);
      return back ? { ...v, stock: v.stock + back } : v;
    });
    tx.update(db.collection(COLLECTIONS.storeProducts()).doc(pid), { variants, updatedAt: now });
  }
}

async function readProductsFor(tx: FirebaseFirestore.Transaction, db: FirebaseFirestore.Firestore, o: StoreOrder) {
  const ids = [...new Set(o.lines.map((l) => l.productId))];
  const snaps = await Promise.all(ids.map((pid) => tx.get(db.collection(COLLECTIONS.storeProducts()).doc(pid))));
  const map = new Map<string, StoreProduct>();
  for (const s of snaps) if (s.exists) map.set(s.id, { ...(s.data() as StoreProduct), id: s.id });
  return map;
}

/** The customer cancels before the studio packs it. Stock goes back. */
export const cancelStoreOrder = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "customer");
  requireStoreRelease();
  const data = validate(storeOrderIdSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "store.order");
  const db = getFirestore();
  const customerId = await requireCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  const ref = db.collection(COLLECTIONS.storeOrders()).doc(data.orderId);
  const order = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const o = snap.data() as StoreOrder | undefined;
    if (!o || o.customerId !== customerId || o.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Order not found.");
    if (o.status === "cancelled") return o;
    if (!customerCanCancelStoreOrder(o)) throw new HttpsError("failed-precondition", "The studio has already packed this order. Message the office to change it.");
    const products = await readProductsFor(tx, db, o);
    const now = new Date().toISOString();
    restoreStock(tx, db, o, products, now);
    const next: StoreOrder = { ...o, status: "cancelled", history: [...o.history, { status: "cancelled", at: now }], updatedAt: now };
    tx.set(ref, next);
    writeAuditLog(tx, { action: "store.order_cancelled", entityType: "StoreOrder", entityId: o.id, user, studioId: null, before: { status: o.status }, after: { status: "cancelled" }, metadata: { by: "customer", number: o.number } });
    return next;
  });
  return { order: orderView(order) };
});

/** Staff: the open and recent orders for the studio. */
export const listStoreOrders = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, ...STAFF);
  requireStoreRelease();
  await enforceRateLimit(subjectFrom(user), "store.admin");
  const db = getFirestore();
  const snap = await db.collection(COLLECTIONS.storeOrders()).where("tenantId", "==", user.claims.tenantId).limit(500).get();
  const orders = snap.docs.map((d) => d.data() as StoreOrder).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200);
  // Staff need a name and phone to call about a pick-up or a delivery.
  const ids = [...new Set(orders.map((o) => o.customerId))];
  const people = ids.length ? await db.getAll(...ids.map((id) => db.collection(COLLECTIONS.customers()).doc(id))) : [];
  const who = new Map(people.filter((d) => d.exists && d.data()?.["tenantId"] === user.claims.tenantId)
    .map((d) => [d.id, { name: String(d.data()?.["name"] ?? ""), phone: String(d.data()?.["phone"] ?? "") }]));
  return {
    orders: orders.map((o) => ({ ...orderView(o), customerId: o.customerId, customerName: who.get(o.customerId)?.name || null, customerPhone: who.get(o.customerId)?.phone || null })),
  };
});

/** Staff: every store item, hidden ones too, with stock counts, plus the store switch. */
export const listStoreProducts = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, ...STAFF);
  requireStoreRelease();
  validate(listStoreProductsSchema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "store.admin");
  const db = getFirestore();
  const tenantId = user.claims.tenantId;
  const settings = settingsFrom((await db.collection(COLLECTIONS.storeSettings()).doc(tenantId).get()).data());
  const products = (await tenantProducts(db, tenantId))
    .sort((a, b) => (a.sortOrder ?? 1000) - (b.sortOrder ?? 1000) || a.name.localeCompare(b.name));
  return { settings: { open: settings.open, deliveryPaise: settings.deliveryPaise >= 0 ? settings.deliveryPaise : 0 }, products };
});

/** Staff: move an order to its next step, or mark it paid. Completing needs the money taken. */
export const updateStoreOrder = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, ...STAFF);
  requireStoreRelease();
  const data = validate(updateStoreOrderSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "store.admin");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.storeOrders()).doc(data.orderId);
  const order = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const o = snap.data() as StoreOrder | undefined;
    if (!o) throw new HttpsError("not-found", "Order not found.");
    assertTenant(user, o.tenantId);
    const now = new Date().toISOString();
    let next: StoreOrder = { ...o };
    if (data.paid) {
      if (o.status === "cancelled") throw new HttpsError("failed-precondition", "This order is cancelled.");
      next.paid = true;
    }
    if (data.status) {
      const to: StoreOrderStatus = data.status;
      if (!storeOrderNextSteps(o).includes(to)) throw new HttpsError("failed-precondition", "This order cannot move to that step. Refresh and try again.");
      if (to === "completed" && !next.paid) throw new HttpsError("failed-precondition", "Take the payment first, then mark it done.");
      if (to === "cancelled" && next.paid) throw new HttpsError("failed-precondition", "This order is paid. Refund it at the counter before cancelling.");
      if (to === "cancelled") restoreStock(tx, db, o, await readProductsFor(tx, db, o), now);
      next = { ...next, status: to, history: [...o.history, { status: to, at: now }] };
    }
    next.updatedAt = now;
    tx.set(ref, next);
    writeAuditLog(tx, {
      action: "store.order_updated", entityType: "StoreOrder", entityId: o.id, user, studioId: user.claims.studioId ?? null,
      before: { status: o.status, paid: o.paid }, after: { status: next.status, paid: next.paid },
      metadata: { number: o.number, customerId: o.customerId, ...(data.reason ? { reason: data.reason } : {}) },
    });
    return next;
  });
  return { order: orderView(order) };
});

/** Admin: add or edit a store item. */
export const saveStoreProduct = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin", "superadmin");
  requireStoreRelease();
  const data = validate(saveStoreProductSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "store.admin");
  const db = getFirestore();
  const col = db.collection(COLLECTIONS.storeProducts());
  const ref = data.productId ? col.doc(data.productId) : col.doc();
  if (new Set(data.variants.map((v) => v.id)).size !== data.variants.length) throw new HttpsError("invalid-argument", "Each size or colour needs its own id.");
  const saved = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const before = snap.data() as StoreProduct | undefined;
    if (data.productId && !before) throw new HttpsError("not-found", "Item not found.");
    if (before) assertTenant(user, before.tenantId);
    const now = new Date().toISOString();
    const p: StoreProduct = {
      id: ref.id, tenantId: user.claims.tenantId, name: data.name, department: data.department, blurb: data.blurb,
      pricePaise: data.pricePaise, active: data.active, variants: data.variants,
      ...(data.fittedAtStudio !== undefined ? { fittedAtStudio: data.fittedAtStudio } : {}),
      ...(data.facts ? { facts: data.facts } : {}), ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      updatedAt: now,
    };
    tx.set(ref, p);
    writeAuditLog(tx, {
      action: "store.product_saved", entityType: "StoreProduct", entityId: ref.id, user, studioId: user.claims.studioId ?? null,
      before: before ? { name: before.name, pricePaise: before.pricePaise, active: before.active } : null,
      after: { name: p.name, pricePaise: p.pricePaise, active: p.active },
    });
    return p;
  });
  return { product: saved };
});

/** Admin: open or close the store and set the delivery charge. */
export const saveStoreSettings = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin", "superadmin");
  requireStoreRelease();
  const data = validate(saveStoreSettingsSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "store.admin");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.storeSettings()).doc(user.claims.tenantId);
  await db.runTransaction(async (tx) => {
    const before = (await tx.get(ref)).data();
    tx.set(ref, { tenantId: user.claims.tenantId, open: data.open, deliveryPaise: data.deliveryPaise, updatedAt: new Date().toISOString() });
    writeAuditLog(tx, {
      action: "store.settings_saved", entityType: "StoreSettings", entityId: user.claims.tenantId, user, studioId: user.claims.studioId ?? null,
      before: before ? { open: before["open"] ?? false, deliveryPaise: before["deliveryPaise"] ?? null } : null,
      after: { open: data.open, deliveryPaise: data.deliveryPaise },
    });
  });
  return { open: data.open, deliveryPaise: data.deliveryPaise };
});
