import { it, expect, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { getStoreCatalogue, placeStoreOrder, listMyStoreOrders, cancelStoreOrder, updateStoreOrder, listStoreOrders, listStoreProducts, saveStoreProduct, saveStoreSettings } from "../../functions/store/store.js";

const db = getFirestore();
beforeAll(() => { if (!process.env["FIRESTORE_EMULATOR_HOST"] || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw new Error("demo emulator required"); });

let n = 0;
const auth = (uid: string, tenantId: string, role = "customer") => ({ uid, token: { role, tenantId, studioId: null } });
const call = (fn: { run: (r: never) => Promise<unknown> }, data: unknown, a: ReturnType<typeof auth>) => fn.run({ data, auth: a } as never) as Promise<any>;
const key = () => `store-key-${Date.now()}-${n++}`.padEnd(20, "x");

async function setup() {
  const tenantId = `store-t-${Date.now()}-${n++}`;
  const uid = `store-c-${n++}`;
  await db.collection("customers").doc(uid).set({ id: uid, tenantId, authUid: uid, name: "Store Buyer", phone: "+919800000999", createdAt: new Date().toISOString() });
  const admin = auth(`store-admin-${n++}`, tenantId, "admin");
  const { product } = await call(saveStoreProduct, { name: "Studio scent No. 1", department: "Scent", blurb: "Clean and warm.", pricePaise: 89900, active: true, variants: [{ id: "clip", label: "Vent clip", stock: 2 }] }, admin);
  const { product: mod } = await call(saveStoreProduct, { name: "Ambient light kit", department: "Mods", blurb: "Soft light.", pricePaise: 650000, active: true, fittedAtStudio: true, variants: [{ id: "warm", label: "Warm white", stock: 1 }] }, admin);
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
  const stock = (await db.collection("storeProducts").doc(s.scent).get()).data()!.variants[0].stock;
  expect(stock).toBe(0);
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
  expect((await db.collection("storeProducts").doc(s.scent).get()).data()!.variants[0].stock).toBe(2);

  const b = (await call(placeStoreOrder, { lines: [{ productId: s.scent, variantId: "clip", quantity: 1 }], fulfilment: "collect", clientKey: key() }, s.customer)).order;
  await expect(call(updateStoreOrder, { orderId: b.id, status: "packed" }, s.customer)).rejects.toThrow();
  await call(updateStoreOrder, { orderId: b.id, status: "packed" }, s.admin);
  await expect(call(cancelStoreOrder, { orderId: b.id }, s.customer)).rejects.toThrow(/packed/);
  await expect(call(updateStoreOrder, { orderId: b.id, status: "completed" }, s.admin)).rejects.toThrow(/cannot move/);
  await call(updateStoreOrder, { orderId: b.id, status: "ready" }, s.admin);
  await expect(call(updateStoreOrder, { orderId: b.id, status: "completed" }, s.admin)).rejects.toThrow(/payment/);
  const done = (await call(updateStoreOrder, { orderId: b.id, status: "completed", paid: true }, s.admin)).order;
  expect(done).toMatchObject({ status: "completed", paid: true });
  expect(done.history.map((h: { status: string }) => h.status)).toEqual(["placed", "packed", "ready", "completed"]);
  const outsider = auth("store-outsider", "another-tenant", "admin");
  await expect(call(updateStoreOrder, { orderId: b.id, paid: true }, outsider)).rejects.toThrow();
});

it("staff see every item with stock (hidden ones too) and orders with the customer's name and phone", async () => {
  const s = await setup();
  await call(saveStoreProduct, { productId: s.mod, name: "Ambient light kit", department: "Mods", blurb: "Soft light.", pricePaise: 650000, active: false, fittedAtStudio: true, variants: [{ id: "warm", label: "Warm white", stock: 4 }] }, s.admin);
  await call(saveStoreSettings, { open: true, deliveryPaise: 4900 }, s.admin);
  const list = await call(listStoreProducts, {}, s.admin);
  expect(list.settings).toEqual({ open: true, deliveryPaise: 4900 });
  expect(list.products.find((p: { id: string }) => p.id === s.mod)).toMatchObject({ active: false, variants: [{ id: "warm", stock: 4 }] });
  await expect(call(listStoreProducts, {}, s.customer)).rejects.toThrow();
  await call(placeStoreOrder, { lines: [{ productId: s.scent, variantId: "clip", quantity: 1 }], fulfilment: "collect", clientKey: key() }, s.customer);
  const { orders } = await call(listStoreOrders, {}, s.admin);
  expect(orders[0]).toMatchObject({ customerName: "Store Buyer", customerPhone: "+919800000999" });
});
