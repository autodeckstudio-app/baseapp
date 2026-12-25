// AutoDeck Store (owner, 16 Dec 2026): customers order in the app and pay at the studio
// or on delivery. They collect at the studio for free, or have it delivered in Ahmedabad for the delivery
// charge the owner sets. Mods are fitted at the studio on a preferred day the studio then confirms.
//
// Customer: getStoreCatalogue, placeStoreOrder, listMyStoreOrders, cancelStoreOrder.
// Staff: listStoreOrders, listStoreProducts, updateStoreOrder (next step, take payment). Admin: saveStoreProduct, saveStoreSettings.
// Counter sales, exchanges, refunds and fitting are in counter.ts; stock in lib/store-stock.ts; money in lib/store-money.ts.
// Every write is a function (rules deny clients) and is audit-logged. Prices and stock come from the server only.
import { createHash, randomInt } from "node:crypto";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { FIRST_STUDIO_ID, STORE_EXCHANGE_DAYS, STORE_PRICE_ERROR_TEXT, customerCanCancelStoreOrder, priceStoreBag, storeAutoCancelAt, storeOrderNeedsFitting, storeOrderNextSteps } from "@autodeck/core";
import type { InventoryItem, InventoryTxn, ServiceJob, StoreOrder, StoreProduct, StoreSettings, StoreOrderStatus } from "@autodeck/core";
import type { AuthorizedUser } from "@autodeck/auth";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { storeReleaseEnabled } from "../../lib/release-gates.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { StockBook, readStoreItems, storeItemId, withStock } from "../../lib/store-stock.js";
import { settleStoreOrder } from "../../lib/store-money.js";
import {
  placeStoreOrderSchema, storeOrderIdSchema, listStoreProductsSchema, updateStoreOrderSchema, saveStoreProductSchema, saveStoreSettingsSchema,
} from "../../schemas/store.js";

const opts = { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() } as const;
const STAFF = ["studio", "admin"] as const;
export const DAY = 86_400_000;

const CLOSED: StoreSettings = { open: false, deliveryPaise: 0 };

export function requireStoreRelease(): void {
  if (!storeReleaseEnabled()) throw new HttpsError("failed-precondition", "The store is not open yet.");
}

export function settingsFrom(data: FirebaseFirestore.DocumentData | undefined): StoreSettings {
  if (!data) return CLOSED;
  const deliveryPaise = Number.isInteger(data["deliveryPaise"]) && data["deliveryPaise"] >= 0 ? data["deliveryPaise"] as number : -1;
  return { open: data["open"] === true, deliveryPaise };
}

/** What a customer may see of an item. Stock is shown only as "sold out" per size or colour. */
function productView(p: StoreProduct) {
  return {
    id: p.id, name: p.name, department: p.department, blurb: p.blurb, pricePaise: p.pricePaise,
    fittedAtStudio: p.fittedAtStudio === true, facts: p.facts ?? [], limitedCount: p.limitedCount ?? null,
    variants: p.variants.map((v) => ({ id: v.id, label: v.label, soldOut: v.stock <= 0 })),
  };
}

export function orderView(o: StoreOrder) {
  return {
    id: o.id, number: o.number, channel: o.channel, lines: o.lines, subtotalPaise: o.subtotalPaise, discountPaise: o.discountPaise,
    exchangeOf: o.exchangeOf ?? null, deliveryPaise: o.deliveryPaise, totalPaise: o.totalPaise,
    fulfilment: o.fulfilment, address: o.address, fittingDay: o.fittingDay, fittingJobId: o.fittingJobId ?? null, note: o.note, giftNote: o.giftNote ?? null,
    status: o.status, paid: o.paid, invoiceId: o.invoiceId ?? null, invoiceNumber: o.invoiceNumber ?? null, refundedPaise: o.refundedPaise ?? 0,
    exchangeUntil: o.exchangeUntil ?? null, cancelsAt: storeAutoCancelAt(o),
    collectionCode: o.collectionCode, history: o.history, createdAt: o.createdAt, updatedAt: o.updatedAt,
  };
}

export async function tenantProducts(db: FirebaseFirestore.Firestore, tenantId: string, staff = false): Promise<StoreProduct[]> {
  const [snap, items] = await Promise.all([db.collection(COLLECTIONS.storeProducts()).where("tenantId", "==", tenantId).get(), readStoreItems(db, tenantId)]);
  return withStock(snap.docs.map((d) => ({ ...(d.data() as StoreProduct), id: d.id })), items, staff);
}

/** The products and stock lines a sale touches, read inside its transaction. */
export async function readForSale(tx: FirebaseFirestore.Transaction, db: FirebaseFirestore.Firestore, tenantId: string, lines: { productId: string; variantId: string }[]) {
  const ids = [...new Set(lines.map((l) => l.productId))];
  const [snaps, stock] = await Promise.all([
    ids.length ? tx.getAll(...ids.map((pid) => db.collection(COLLECTIONS.storeProducts()).doc(pid))) : [],
    StockBook.read(tx, db, tenantId, lines),
  ]);
  const found = snaps.filter((s) => s.exists).map((s) => ({ ...(s.data() as StoreProduct), id: s.id })).filter((p) => p.tenantId === tenantId);
  return { products: withStock(found, stock.items), stock };
}

/** The next order number. Read before the transaction's writes, then call `take` with them. */
export async function nextStoreNumber(tx: FirebaseFirestore.Transaction, db: FirebaseFirestore.Firestore, tenantId: string) {
  const ref = db.collection(COLLECTIONS.storeCounters()).doc(tenantId);
  const next = (Number((await tx.get(ref)).data()?.["last"]) || 1000) + 1;
  return { number: `AD-S-${next}`, take: () => { tx.set(ref, { last: next, tenantId }, { merge: true }); } };
}

/** What changes on an order the moment the buyer has the goods. */
export function handedOver(now: string): Pick<StoreOrder, "exchangeUntil"> {
  return { exchangeUntil: new Date(Date.parse(now) + STORE_EXCHANGE_DAYS * DAY).toISOString() };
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

  const order = await db.runTransaction(async (tx) => {
    const settings = settingsFrom((await tx.get(settingsRef)).data());
    if (!settings.open) throw new HttpsError("failed-precondition", "The store is not open yet.");
    const existing = await tx.get(orderRef);
    if (existing.exists) return existing.data() as StoreOrder;
    const { products, stock } = await readForSale(tx, db, tenantId, data.lines);
    const priced = priceStoreBag(products, settings, data.lines, data.fulfilment);
    if (!priced.ok) throw new HttpsError("failed-precondition", STORE_PRICE_ERROR_TEXT[priced.code]);
    const hasFitting = priced.lines.some((l) => l.fittedAtStudio);
    const { number, take } = await nextStoreNumber(tx, db, tenantId);
    const now = new Date().toISOString();
    const o: StoreOrder = {
      id: orderRef.id, tenantId, studioId: FIRST_STUDIO_ID, channel: "app", customerId, number,
      lines: priced.lines, subtotalPaise: priced.subtotalPaise, discountPaise: 0, discountReason: null, deliveryPaise: priced.deliveryPaise, totalPaise: priced.totalPaise,
      fulfilment: data.fulfilment, address: data.fulfilment === "deliver" ? data.address ?? null : null,
      fittingDay: hasFitting ? data.fittingDay ?? null : null, note: data.note || null, giftNote: data.giftNote ?? null,
      status: "placed", paid: false, collectionCode: String(randomInt(1000, 10000)),
      history: [{ status: "placed", at: now }], createdAt: now, updatedAt: now,
    };
    // Hold the stock now; a cancel frees it. The count goes down when the customer gets the goods.
    for (const l of o.lines) stock.hold(l, l.quantity);
    stock.write(tx, db, { orderId: o.id, note: o.number, uid: user.uid, now });
    take();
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

/** The customer cancels before the studio packs it. The held stock is free again. */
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
    if (o.paid) throw new HttpsError("failed-precondition", "This order is paid. Message the office to cancel it.");
    const stock = await StockBook.read(tx, db, o.tenantId, o.lines);
    const now = new Date().toISOString();
    for (const l of o.lines) stock.release(l, l.quantity);
    stock.write(tx, db, { orderId: o.id, note: o.number, uid: user.uid, now });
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
  // Newest first, plus every order still open however old it is, so none drops off the list.
  const col = db.collection(COLLECTIONS.storeOrders());
  const [recent, open] = await Promise.all([
    col.orderBy("createdAt", "desc").limit(200).get(),
    col.where("status", "in", ["placed", "packed", "ready", "out_for_delivery"]).limit(500).get(),
  ]);
  const byId = new Map([...recent.docs, ...open.docs].map((d) => [d.id, d.data() as StoreOrder]));
  const orders = [...byId.values()].filter((o) => o.tenantId === user.claims.tenantId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Staff need a name and phone to call about a pick-up or a delivery.
  const ids = [...new Set(orders.flatMap((o) => (o.customerId ? [o.customerId] : [])))];
  const people = ids.length ? await db.getAll(...ids.map((id) => db.collection(COLLECTIONS.customers()).doc(id))) : [];
  const who = new Map(people.filter((d) => d.exists && d.data()?.["tenantId"] === user.claims.tenantId)
    .map((d) => [d.id, { name: String(d.data()?.["name"] ?? ""), phone: String(d.data()?.["phone"] ?? "") }]));
  return {
    visits: orders.some((o) => storeOrderNeedsFitting(o) && storeOrderNextSteps(o).length > 0) ? await openVisits(db, user) : [],
    orders: orders.map((o) => {
      const c = o.customerId ? who.get(o.customerId) : undefined;
      return {
        ...orderView(o), customerId: o.customerId, customerName: c?.name || o.buyerName || null, customerPhone: c?.phone || o.buyerPhone || null,
        discountReason: o.discountReason, refunds: o.refunds ?? [],
      };
    }),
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
  const products = (await tenantProducts(db, tenantId, true))
    .sort((a, b) => (a.sortOrder ?? 1000) - (b.sortOrder ?? 1000) || a.name.localeCompare(b.name));
  return { settings: { open: settings.open, deliveryPaise: settings.deliveryPaise >= 0 ? settings.deliveryPaise : 0 }, products };
});

/** Cars booked in or on the floor, so staff can say which visit fits a part. */
async function openVisits(db: FirebaseFirestore.Firestore, user: AuthorizedUser): Promise<{ jobId: string; customerId: string; label: string }[]> {
  const snap = await db.collection(COLLECTIONS.jobs()).where("tenantId", "==", user.claims.tenantId)
    .where("status", "in", ["PENDING_VEHICLE", "STANDBY", "VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"]).limit(300).get();
  const jobs = snap.docs.map((d) => ({ ...(d.data() as ServiceJob), id: d.id })).filter((j) => user.claims.role === "admin" || j.studioId === user.claims.studioId);
  if (jobs.length === 0) return [];
  const cars = await db.getAll(...[...new Set(jobs.map((j) => j.vehicleId))].map((id) => db.collection(COLLECTIONS.vehicles()).doc(id)), { fieldMask: ["make", "model", "registrationNumber"] });
  const carOf = new Map(cars.map((c) => [c.id, [c.get("model") || c.get("make"), c.get("registrationNumber")].filter(Boolean).join(", ")]));
  return jobs.map((j) => ({
    jobId: j.id, customerId: j.customerId,
    label: [carOf.get(j.vehicleId) || "Car", new Date(j.scheduledAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })].join(" · "),
  }));
}

/** Staff: move an order to its next step, take its payment, or both. The buyer gets the goods only once they are paid for. */
export const updateStoreOrder = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, ...STAFF);
  requireStoreRelease();
  const data = validate(updateStoreOrderSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "store.admin");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.storeOrders()).doc(data.orderId);
  const order = await db.runTransaction(async (tx) => {
    const o = (await tx.get(ref)).data() as StoreOrder | undefined;
    if (!o) throw new HttpsError("not-found", "Order not found.");
    assertTenant(user, o.tenantId);
    const to: StoreOrderStatus | undefined = data.status;
    if (to && !storeOrderNextSteps(o).includes(to)) throw new HttpsError("failed-precondition", "This order cannot move to that step. Refresh and try again.");
    if (data.payment && o.status === "cancelled") throw new HttpsError("failed-precondition", "This order is cancelled.");
    if (data.payment && o.paid) throw new HttpsError("failed-precondition", "This order is already paid.");
    if (to === "completed" && !o.paid && !data.payment) throw new HttpsError("failed-precondition", "Take the payment first, then mark it done.");
    if (to === "cancelled" && (o.paid || data.payment)) throw new HttpsError("failed-precondition", "This order is paid. The office refunds it, and that cancels it.");
    if (to === "completed" && storeOrderNeedsFitting(o)) {
      if (!o.fittingJobId) throw new HttpsError("failed-precondition", "Choose the visit that fits this part first.");
      const job = (await tx.get(db.collection(COLLECTIONS.jobs()).doc(o.fittingJobId))).data() as ServiceJob | undefined;
      if (!job || !["IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED"].includes(job.status)) {
        throw new HttpsError("failed-precondition", "Work on the car has not started, so the part is not fitted yet.");
      }
    }
    const now = new Date().toISOString();
    const stock = to === "completed" || to === "cancelled" ? await StockBook.read(tx, db, o.tenantId, o.lines) : null;
    const money = data.payment ? await settleStoreOrder(tx, db, user, o, data.payment, now) : {};
    for (const l of stock ? o.lines : []) {
      if (to === "completed") stock!.sell(l, l.quantity, true);
      else stock!.release(l, l.quantity);
    }
    stock?.write(tx, db, { orderId: o.id, note: o.number, uid: user.uid, now });
    const next: StoreOrder = {
      ...o, ...money, ...(to ? { status: to, history: [...o.history, { status: to, at: now }] } : {}), ...(to === "completed" ? handedOver(now) : {}), updatedAt: now,
    };
    tx.set(ref, next);
    writeAuditLog(tx, {
      action: "store.order_updated", entityType: "StoreOrder", entityId: o.id, user, studioId: o.studioId,
      before: { status: o.status, paid: o.paid }, after: { status: next.status, paid: next.paid },
      metadata: { number: o.number, customerId: o.customerId, ...(data.reason ? { reason: data.reason } : {}) },
    });
    return next;
  });
  return { order: orderView(order) };
});

/** A readable code for a new size or colour, e.g. SCE-STUDIO-VENTCL. */
function newSku(p: { department: string; name: string }, label: string, taken: Set<string>): string {
  const part = (s: string, n: number) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, n);
  const base = [part(p.department, 3), part(p.name, 6), part(label, 6)].filter(Boolean).join("-");
  let sku = base;
  for (let n = 2; taken.has(sku); n++) sku = `${base}-${n}`;
  taken.add(sku);
  return sku;
}

/** Admin: add or edit a store item. */
export const saveStoreProduct = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  requireStoreRelease();
  const data = validate(saveStoreProductSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "store.admin");
  const db = getFirestore();
  const col = db.collection(COLLECTIONS.storeProducts());
  const ref = data.productId ? col.doc(data.productId) : col.doc();
  if (new Set(data.variants.map((v) => v.id)).size !== data.variants.length) throw new HttpsError("invalid-argument", "Each size or colour needs its own id.");
  const saved = await db.runTransaction(async (tx) => {
    const [snap, shelf] = await Promise.all([
      tx.get(ref), tx.get(db.collection(COLLECTIONS.inventoryItems()).where("tenantId", "==", user.claims.tenantId).where("category", "==", "RETAIL")),
    ]);
    const before = snap.data() as StoreProduct | undefined;
    if (data.productId && !before) throw new HttpsError("not-found", "Item not found.");
    if (before) assertTenant(user, before.tenantId);
    const now = new Date().toISOString();
    const p: StoreProduct = {
      id: ref.id, tenantId: user.claims.tenantId, name: data.name, department: data.department, blurb: data.blurb,
      pricePaise: data.pricePaise, active: data.active, variants: data.variants.map((v) => ({ id: v.id, label: v.label, stock: 0 })),
      ...(data.fittedAtStudio !== undefined ? { fittedAtStudio: data.fittedAtStudio } : {}),
      ...(data.facts ? { facts: data.facts } : {}), ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      ...(data.limitedCount ? { limitedCount: data.limitedCount } : {}),
      updatedAt: now,
    };

    // Each size or colour has one stock line. Its count changes only through recorded movements.
    const items = new Map(shelf.docs.map((d) => [d.id, d.data() as InventoryItem]));
    const mine = new Set(data.variants.map((v) => storeItemId({ productId: ref.id, variantId: v.id })));
    const others = [...items.values()].filter((i) => !mine.has(i.id));
    const skus = new Set(others.map((i) => i.sku ?? "")), barcodes = new Set(others.map((i) => i.barcode ?? ""));
    for (const v of data.variants) {
      const sku = v.sku?.toUpperCase();
      if ((sku && skus.has(sku)) || (v.barcode && barcodes.has(v.barcode))) throw new HttpsError("already-exists", `The code on ${v.label} is already used by another item.`);
      if (sku) skus.add(sku);
      if (v.barcode) barcodes.add(v.barcode);
    }
    for (const old of before?.variants ?? []) {
      const i = items.get(storeItemId({ productId: ref.id, variantId: old.id }));
      if (!i || mine.has(i.id)) continue;
      if (i.stockQty > 0 || (i.heldQty ?? 0) > 0) throw new HttpsError("failed-precondition", `${old.label} still has stock. Bring it to 0 in Stock before removing it.`);
      tx.update(db.collection(COLLECTIONS.inventoryItems()).doc(i.id), { active: false, updatedAt: now });
    }
    for (const v of data.variants) {
      const id = storeItemId({ productId: ref.id, variantId: v.id });
      const old = items.get(id);
      const opening = before?.variants.some((x) => x.id === v.id) && old ? 0 : v.openingStock ?? 0;
      const item: InventoryItem = {
        id, tenantId: p.tenantId, studioId: FIRST_STUDIO_ID, category: "RETAIL", unit: "PCS", lowStockThreshold: 0, costPerUnit: 0, heldQty: 0, createdAt: now,
        ...old,
        name: `${p.name} (${v.label})`, storeProductId: ref.id, storeVariantId: v.id, stockQty: (old?.stockQty ?? 0) + opening, active: true,
        sku: v.sku?.toUpperCase() || old?.sku || newSku(p, v.label, skus), barcode: v.barcode === undefined ? old?.barcode ?? null : v.barcode || null, updatedAt: now,
      };
      tx.set(db.collection(COLLECTIONS.inventoryItems()).doc(id), item);
      if (opening > 0) {
        const t = db.collection(COLLECTIONS.inventoryTxns()).doc();
        const row: InventoryTxn = { id: t.id, tenantId: p.tenantId, studioId: item.studioId, itemId: id, type: "PURCHASE", qtyDelta: opening, refType: "none", refId: null, notes: "First count", createdBy: user.uid, createdAt: now };
        tx.set(t, row);
      }
    }
    tx.set(ref, { ...p, variants: p.variants.map((v) => ({ id: v.id, label: v.label })) });
    writeAuditLog(tx, {
      action: "store.product_saved", entityType: "StoreProduct", entityId: ref.id, user, studioId: user.claims.studioId ?? null,
      before: before ? { name: before.name, pricePaise: before.pricePaise, active: before.active } : null,
      after: { name: p.name, pricePaise: p.pricePaise, active: p.active },
    });
    return p.id;
  });
  const product = (await tenantProducts(db, user.claims.tenantId, true)).find((p) => p.id === saved);
  return { product };
});

/** Admin: open or close the store and set the delivery charge. */
export const saveStoreSettings = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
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
