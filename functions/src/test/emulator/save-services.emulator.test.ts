// Office Services, Save: live for everyone at once, in one step, or not at all.
import { beforeEach, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { Service } from "@autodeck/core";
import { getServiceCatalogue } from "../../functions/service/getServiceCatalogue.js";
import { readPublicCatalogue } from "../../functions/service/getPublicCatalogue.js";
import { saveServices } from "../../functions/service/saveServices.js";
import { buildCustomerCatalogueSnapshot } from "../../lib/catalogue-customer-snapshot.js";

const db = getFirestore(), tenantId = "automodz";
const menu = { home: "washing", family: "Exterior wash", priceMode: "fixed", priceNote: "", priceCondition: "" };
const base = { name: "Regular Wash", brand: null, description: "Exterior wash", category: "washing", basePrice: 50000, currency: "INR", estimatedDurationMinutes: 45, warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null, vehicleCategoryPricing: [], requiredBayType: "wash", membershipWashEligible: false, displayOrder: 1, active: true, customerMenu: menu };
const wash = { ...base, id: "wash", tenantId, createdAt: "old", updatedAt: "old", internalNotes: "PRIVATE", productKey: "keep-me" }, seal = { ...wash, id: "seal", name: "Wash & Seal", basePrice: 210000 };
const call = (data: unknown, role = "admin", tenant = tenantId) => saveServices.run({ data, auth: { uid: "owner", token: { role, tenantId: tenant, studioId: null } } } as never) as Promise<{ serviceIds: string[] }>;
const save = (id: string | null, payload: object, expectedUpdatedAt: string | null = id ? "old" : null) => call({ items: [{ serviceId: id, expectedUpdatedAt, payload: { ...base, ...payload } }], removeDrafts: [] });
const stored = async (id: string) => (await db.collection("services").doc(id).get()).data() as Service & Record<string, unknown>;
const draft = (id: string, serviceId: string | null, state = "draft", tenant = tenantId) => db.collection("catalogueDrafts").doc(id).set({ id, tenantId: tenant, serviceId, state, version: 1, payload: { name: id }, updatedAt: "old" });
const state = async (id: string) => (await db.collection("catalogueDrafts").doc(id).get()).data()?.["state"];

beforeEach(async () => {
  for (const c of ["services", "servicePrivate", "catalogueCustomerSnapshots", "catalogueDrafts", "cataloguePublishLocks", "cataloguePublishedVersions", "rateLimits", "auditLog"]) await Promise.all((await db.collection(c).get()).docs.map((d) => d.ref.delete()));
  await db.collection("services").doc("wash").set(wash); await db.collection("services").doc("seal").set(seal);
  await db.collection("catalogueCustomerSnapshots").doc(tenantId).set(buildCustomerCatalogueSnapshot({ tenantId, publishId: "first", publishedAt: null, rows: [wash, seal] as unknown as Service[], changes: [] }));
});

it("one save and the customer app, the website and the record all say the new price", async () => {
  await draft("waiting", "wash"); await draft("done", "wash", "published"); await draft("other", "seal");
  await save("wash", { basePrice: 60000, internalRating: "B" });
  const web = await readPublicCatalogue(), app = await getServiceCatalogue.run({ data: {}, auth: { uid: "c", token: { role: "customer", tenantId } } } as never) as { services: Service[] };
  expect(web.services.map((s) => [s.id, s.basePrice]).sort()).toEqual([["seal", 210000], ["wash", 60000]]);
  expect(app.services).toEqual(web.services);
  expect(JSON.stringify(web)).not.toMatch(/PRIVATE|internalRating/);
  const s = await stored("wash");
  expect(s).toMatchObject({ basePrice: 60000, internalNotes: "PRIVATE", productKey: "keep-me", createdAt: "old" }); // what the form does not hold is kept
  expect(s.updatedAt).not.toBe("old"); expect(s["internalRating"]).toBeUndefined();
  expect((await db.collection("servicePrivate").doc("wash").get()).data()?.["internalRating"]).toBe("B");
  expect([await state("waiting"), await state("done"), await state("other")]).toEqual(["discarded", "published", "draft"]);
  const log = (await db.collection("auditLog").where("entityId", "==", "wash").get()).docs.map((d) => d.data());
  expect(log).toHaveLength(1); expect(log[0]).toMatchObject({ action: "service.updated", before: { basePrice: 50000 }, after: { basePrice: 60000 } });
});
it("taking one off the menu hides it from customers and keeps the record; putting it back shows it again", async () => {
  await save("wash", { active: false });
  expect((await readPublicCatalogue()).services.map((s) => s.id)).toEqual(["seal"]);
  await save("wash", { active: true }, (await stored("wash")).updatedAt);
  expect((await readPublicCatalogue()).services.map((s) => s.id).sort()).toEqual(["seal", "wash"]);
});
it("a new service is live with safe starting values", async () => {
  const { active, vehicleCategoryPricing, requiredBayType, membershipWashEligible, displayOrder, currency, ...few } = base;
  const { serviceIds: [id = ""] } = await call({ items: [{ serviceId: null, expectedUpdatedAt: null, payload: { ...few, name: "Foam wash" } }], removeDrafts: [] });
  expect(await stored(id)).toMatchObject({ id, tenantId, name: "Foam wash", active: true, currency: "INR", requiredBayType: "general", vehicleCategoryPricing: [] });
  expect((await readPublicCatalogue()).services.map((s) => s.name)).toContain("Foam wash");
});
it("saves nothing at all when one of them changed on another screen", async () => {
  await expect(call({ items: [{ serviceId: "wash", expectedUpdatedAt: "old", payload: { ...base, basePrice: 1000 } }, { serviceId: "seal", expectedUpdatedAt: "older", payload: { ...base, basePrice: 1000 } }], removeDrafts: [] })).rejects.toMatchObject({ code: "aborted" });
  expect([(await stored("wash")).basePrice, (await readPublicCatalogue()).publishId]).toEqual([50000, "first"]);
});
it("refuses a price with no time, the same service twice, a service from elsewhere, and anyone but the owner", async () => {
  await expect(save("wash", { estimatedDurationMinutes: 0 })).rejects.toMatchObject({ code: "invalid-argument" });
  const one = { serviceId: "wash", expectedUpdatedAt: "old", payload: base };
  await expect(call({ items: [one, one], removeDrafts: [] })).rejects.toMatchObject({ code: "invalid-argument" });
  await expect(call({ items: [], removeDrafts: [] })).rejects.toMatchObject({ code: "invalid-argument" });
  await expect(call({ items: [one], removeDrafts: [] }, "admin", "another")).rejects.toMatchObject({ code: "not-found" });
  for (const role of ["studio", "customer"]) await expect(call({ items: [one], removeDrafts: [] }, role)).rejects.toMatchObject({ code: "permission-denied" });
  expect((await stored("wash")).updatedAt).toBe("old");
});
it("lets go of old waiting changes, and never one from elsewhere", async () => {
  await draft("a", null); await draft("b", "wash", "reviewed"); await draft("c", null, "draft", "another");
  await call({ items: [], removeDrafts: ["a", "b", "c", "none"] });
  expect([await state("a"), await state("b"), await state("c")]).toEqual(["discarded", "discarded", "draft"]);
  expect((await readPublicCatalogue()).publishId).toBe("first");
});
it("an old publish that is running now is waited for; one that got stuck does not block the menu", async () => {
  const lock = db.collection("cataloguePublishLocks").doc(tenantId);
  await lock.set({ tenantId, activePublishId: "p", updatedAt: new Date().toISOString() });
  await expect(save("wash", { basePrice: 60000 })).rejects.toMatchObject({ code: "aborted" });
  await lock.set({ tenantId, activePublishId: "p", updatedAt: "2026-12-01T00:00:00.000Z" });
  await save("wash", { basePrice: 60000 });
  expect((await lock.get()).data()?.["activePublishId"]).toBeNull();
});
