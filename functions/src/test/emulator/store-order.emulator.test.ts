import { it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { readPublicStore } from "../../functions/store/getPublicStore.js";
import { getStoreCatalogue, placeStoreOrder, listMyStoreOrders, cancelStoreOrder, updateStoreOrder, listStoreOrders, listStoreProducts, saveStoreProduct, saveStoreSettings } from "../../functions/store/store.js";

const db = getFirestore();
beforeAll(() => { if (!process.env["FIRESTORE_EMULATOR_HOST"] || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw new Error("demo emulator required"); });

beforeEach(() => vi.stubEnv("STORE_RELEASE_ENABLED", "true"));
afterEach(() => vi.unstubAllEnvs());

let n = 0;
const auth = (uid: string, tenantId: string, role = "customer") => ({ uid, token: { role, tenantId, studioId: null } });
const call = (fn: { run: (r: never) => Promise<unknown> }, data: unknown, a: ReturnType<typeof auth>) => fn.run({ data, auth: a } as never) as Promise<any>;
const key = () => `store-key-${Date.now()}-${n++}`.padEnd(20, "x");

const shelf = async (productId: string, variantId: string) => {
  const i = (await db.collection("inventoryItems").doc(`store_${productId}__${variantId}`).get()).data()!;
  return { onHand: i["stockQty"], held: i["heldQty"] };
};

async function setup() {
  const tenantId = `store-t-${Date.now()}-${n++}`;
  const uid = `store-c-${n++}`;
  await db.collection("customers").doc(uid).set({ id: uid, tenantId, authUid: uid, name: "Store Buyer", phone: "+919800000999", createdAt: new Date().toISOString() });
  const admin = auth(`store-admin-${n++}`, tenantId, "admin");
  const { product } = await call(saveStoreProduct, { name: "Studio scent No. 1", department: "Scent", blurb: "Clean and warm.", pricePaise: 89900, active: true, variants: [{ id: "clip", label: "Vent clip", openingStock: 2 }] }, admin);
  const { product: mod } = await call(saveStoreProduct, { name: "Ambient light kit", department: "Mods", blurb: "Soft light.", pricePaise: 650000, active: true, fittedAtStudio: true, variants: [{ id: "warm", label: "Warm white", openingStock: 1 }] }, admin);
  return { tenantId, customer: auth(uid, tenantId), admin, scent: product.id as string, mod: mod.id as string };
}

it("the store stays closed to customers until the admin opens it; staff can preview", async () => {
  const s = await setup();
  expect(await call(getStoreCatalogue, {}, s.customer)).toEqual({ open: false, deliveryPaise: null, products: [] });
  expect((await call(getStoreCatalogue, {}, s.admin)).products).toHaveLength(2);
  await expect(call(placeStoreOrder, { lines: [{ productId: s.scent, variantId: "clip", quantity: 1 }], fulfilment: "collect", clientKey: key() }, s.customer)).rejects.toThrow(/not open/);
  await call(saveStoreSettings, { open: true, deliveryPaise: 9900 }, s.admin);
  const cat = await call(getStoreCatalogue, {}, s.customer);
  expect(cat.open).toBe(true);
  expect(cat.deliveryPaise).toBe(9900);
  expect(cat.products.find((p: { id: string }) => p.id === s.scent).variants[0]).toEqual({ id: "clip", label: "Vent clip", soldOut: false });
  await expect(call(saveStoreSettings, { open: false, deliveryPaise: 0 }, s.customer)).rejects.toThrow();
});

it("the website shelf is empty while the store is closed, then shows items with a price and no stock counts", async () => {
  const s = await setup();
  expect(await readPublicStore(s.tenantId)).toEqual({ open: false, products: [] });
  await call(saveStoreSettings, { open: true, deliveryPaise: 9900 }, s.admin);
  const shelfNow = await readPublicStore(s.tenantId);
  expect(shelfNow.open).toBe(true);
  expect(shelfNow.products.find((p) => p.id === s.scent)).toMatchObject({ name: "Studio scent No. 1", priceLabel: "\u20b9899", soldOut: false, variants: [{ label: "Vent clip", soldOut: false }] });
  expect(JSON.stringify(shelfNow)).not.toMatch(/stock|sku|barcode|tenantId|pricePaise|held/i);
  vi.stubEnv("STORE_RELEASE_ENABLED", undefined);
  expect(await readPublicStore(s.tenantId)).toEqual({ open: false, products: [] });
});

it("places an order priced on the server, holds stock, replays the same key, and lists it for the customer only", async () => {
  const s = await setup();
  await call(saveStoreSettings, { open: true, deliveryPaise: 9900 }, s.admin);
  const k = key();
  const req = { lines: [{ productId: s.scent, variantId: "clip", quantity: 2 }], fulfilment: "deliver", address: "12 Satellite Road, Ahmedabad 380015", clientKey: k };
  const first = (await call(placeStoreOrder, req, s.customer)).order;
  expect(first).toMatchObject({ subtotalPaise: 179800, deliveryPaise: 9900, totalPaise: 189700, status: "placed", paid: false, fulfilment: "deliver" });
  expect(first.number).toMatch(/^AD-S-\d+$/);
  expect(first.collectionCode).toMatch(/^\d{4}$/);
  expect((await call(placeStoreOrder, req, s.customer)).order.id).toBe(first.id);
  expect(await shelf(s.scent, "clip")).toEqual({ onHand: 2, held: 2 });
  await expect(call(placeStoreOrder, { lines: [{ productId: s.scent, variantId: "clip", quantity: 1 }], fulfilment: "collect", clientKey: key() }, s.customer)).rejects.toThrow(/sold out/);
  await expect(call(placeStoreOrder, { ...req, clientKey: key(), lines: [{ productId: s.scent, variantId: "clip", quantity: 1 }], totalPaise: 1 }, s.customer)).rejects.toThrow();
  const mine = (await call(listMyStoreOrders, {}, s.customer)).orders;
  expect(mine.map((o: { id: string }) => o.id)).toEqual([first.id]);
  const other = await setup();
  expect((await call(listMyStoreOrders, {}, other.customer)).orders).toEqual([]);
  const audit = await db.collection("auditLog").where("entityId", "==", first.id).get();
  expect(audit.docs.map((d) => d.data()["action"])).toContain("store.order_placed");
});

it("a mod keeps the preferred fitting day; collecting is free", async () => {
  const s = await setup();
  await call(saveStoreSettings, { open: true, deliveryPaise: 9900 }, s.admin);
  const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const o = (await call(placeStoreOrder, { lines: [{ productId: s.mod, variantId: "warm", quantity: 1 }], fulfilment: "collect", fittingDay: day, clientKey: key() }, s.customer)).order;
  expect(o).toMatchObject({ totalPaise: 650000, deliveryPaise: 0, fittingDay: day, address: null });
  await expect(call(placeStoreOrder, { lines: [{ productId: s.scent, variantId: "clip", quantity: 1 }], fulfilment: "collect", fittingDay: "2020-01-01", clientKey: key() }, s.customer)).rejects.toThrow(/fitting day/);
});

it("customer cancels before packing and stock comes back; staff steps need payment before done", async () => {
  const s = await setup();
  await call(saveStoreSettings, { open: true, deliveryPaise: 9900 }, s.admin);
  const a = (await call(placeStoreOrder, { lines: [{ productId: s.scent, variantId: "clip", quantity: 1 }], fulfilment: "collect", clientKey: key() }, s.customer)).order;
  expect((await call(cancelStoreOrder, { orderId: a.id }, s.customer)).order.status).toBe("cancelled");
  expect(await shelf(s.scent, "clip")).toEqual({ onHand: 2, held: 0 });

  const b = (await call(placeStoreOrder, { lines: [{ productId: s.scent, variantId: "clip", quantity: 1 }], fulfilment: "collect", clientKey: key() }, s.customer)).order;
  await expect(call(updateStoreOrder, { orderId: b.id, status: "packed" }, s.customer)).rejects.toThrow();
  await call(updateStoreOrder, { orderId: b.id, status: "packed" }, s.admin);
  await expect(call(cancelStoreOrder, { orderId: b.id }, s.customer)).rejects.toThrow(/packed/);
  await expect(call(updateStoreOrder, { orderId: b.id, status: "completed" }, s.admin)).rejects.toThrow(/cannot move/);
  await call(updateStoreOrder, { orderId: b.id, status: "ready" }, s.admin);
  await expect(call(updateStoreOrder, { orderId: b.id, status: "completed" }, s.admin)).rejects.toThrow(/payment/);
  const done = (await call(updateStoreOrder, { orderId: b.id, status: "completed", payment: { method: "cash" } }, s.admin)).order;
  expect(done).toMatchObject({ status: "completed", paid: true });
  expect(await shelf(s.scent, "clip")).toEqual({ onHand: 1, held: 0 });
  expect(done.history.map((h: { status: string }) => h.status)).toEqual(["placed", "packed", "ready", "completed"]);
  const outsider = auth("store-outsider", "another-tenant", "admin");
  await expect(call(updateStoreOrder, { orderId: b.id, status: "packed" }, outsider)).rejects.toThrow();
});

it("staff see every item with stock (hidden ones too) and orders with the customer's name and phone", async () => {
  const s = await setup();
  await call(saveStoreProduct, { productId: s.mod, name: "Ambient light kit", department: "Mods", blurb: "Soft light.", pricePaise: 650000, active: false, fittedAtStudio: true, variants: [{ id: "warm", label: "Warm white", openingStock: 9 }] }, s.admin);
  await call(saveStoreSettings, { open: true, deliveryPaise: 4900 }, s.admin);
  const list = await call(listStoreProducts, {}, s.admin);
  expect(list.settings).toEqual({ open: true, deliveryPaise: 4900 });
  expect(list.products.find((p: { id: string }) => p.id === s.mod)).toMatchObject({ active: false, variants: [{ id: "warm", stock: 1, onHand: 1, held: 0, sku: "MOD-AMBIEN-WARMWH" }] }); // an existing size keeps its count
  await expect(call(listStoreProducts, {}, s.customer)).rejects.toThrow();
  await call(placeStoreOrder, { lines: [{ productId: s.scent, variantId: "clip", quantity: 1 }], fulfilment: "collect", clientKey: key() }, s.customer);
  const { orders } = await call(listStoreOrders, {}, s.admin);
  expect(orders[0]).toMatchObject({ customerName: "Store Buyer", customerPhone: "+919800000999" });
});

it("defaults to off for every store callable, even with a saved open setting and an existing order", async () => {
  const s = await setup();
  await call(saveStoreSettings, { open: true, deliveryPaise: 9900 }, s.admin);
  const req = { lines: [{ productId: s.scent, variantId: "clip", quantity: 1 }], fulfilment: "collect", clientKey: key() };
  const { order } = await call(placeStoreOrder, req, s.customer);
  vi.stubEnv("STORE_RELEASE_ENABLED", undefined);

  const closedCatalogue = { open: false, deliveryPaise: null, products: [] };
  expect(await call(getStoreCatalogue, {}, s.customer)).toEqual(closedCatalogue);
  expect(await call(getStoreCatalogue, {}, s.admin)).toEqual(closedCatalogue);
  const closed = { code: "failed-precondition", message: "The store is not open yet." };
  await expect(call(placeStoreOrder, { ...req, clientKey: key() }, s.customer)).rejects.toMatchObject(closed);
  await expect(call(placeStoreOrder, req, s.customer)).rejects.toMatchObject(closed);
  await expect(call(listMyStoreOrders, {}, s.customer)).rejects.toMatchObject(closed);
  await expect(call(cancelStoreOrder, { orderId: order.id }, s.customer)).rejects.toMatchObject(closed);
  await expect(call(listStoreOrders, {}, s.admin)).rejects.toMatchObject(closed);
  await expect(call(listStoreProducts, {}, s.admin)).rejects.toMatchObject(closed);
  await expect(call(updateStoreOrder, { orderId: order.id, status: "packed" }, s.admin)).rejects.toMatchObject(closed);
  await expect(call(saveStoreProduct, {
    productId: s.scent, name: "Changed scent", department: "Scent", blurb: "Changed.",
    pricePaise: 9000, active: true, variants: [{ id: "clip", label: "Vent clip" }],
  }, s.admin)).rejects.toMatchObject(closed);
  await expect(call(saveStoreSettings, { open: true, deliveryPaise: 0 }, s.admin)).rejects.toMatchObject(closed);

  expect((await db.collection("storeOrders").where("tenantId", "==", s.tenantId).get()).docs.map((d) => d.id)).toEqual([order.id]);
  expect((await db.collection("storeOrders").doc(order.id).get()).data()?.["status"]).toBe("placed");
  expect(await shelf(s.scent, "clip")).toEqual({ onHand: 2, held: 1 });
  expect((await db.collection("storeSettings").doc(s.tenantId).get()).data()?.["deliveryPaise"]).toBe(9900);
});

it("rejects checkout retries after the tenant closes a released store", async () => {
  const s = await setup();
  await call(saveStoreSettings, { open: true, deliveryPaise: 0 }, s.admin);
  const req = { lines: [{ productId: s.scent, variantId: "clip", quantity: 1 }], fulfilment: "collect", clientKey: key() };
  const { order } = await call(placeStoreOrder, req, s.customer);
  await call(saveStoreSettings, { open: false, deliveryPaise: 0 }, s.admin);
  await expect(call(placeStoreOrder, req, s.customer)).rejects.toMatchObject({ code: "failed-precondition" });
  expect((await call(listMyStoreOrders, {}, s.customer)).orders[0].id).toBe(order.id);
});
