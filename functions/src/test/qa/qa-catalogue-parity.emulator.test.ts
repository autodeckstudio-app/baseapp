/**
 * QA rule A: one catalogue.
 *
 * Seeds a full copy of the live catalogue (fixtures/final-73-catalogue-offline.json,
 * "live" rows) under the real tenant id, because only the real tenant uses the
 * published customer menu. Then checks, for every service including garage
 * (brake, tyre, oil and filter), wash, detailing, ceramic, PPF and plans:
 *   - Studio and Customer get the same services, names, descriptions and prices.
 *   - The admin readback of the published menu equals what Studio and Customer see.
 *   - The price on a catalogue tile equals the price the booking engine charges,
 *     for every car size, whoever asks (customer, staff, admin).
 *   - A direct admin edit cannot drift the live price away from the published
 *     menu (it must go through Review and publish).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FIRST_TENANT_ID, CAR_SEGMENTS, isSizePriced, type Service, type VehicleCategory } from "@autodeck/core";
import fixture from "../fixtures/final-73-catalogue-offline.json";
import { getServiceCatalogue } from "../../functions/service/getServiceCatalogue.js";
import { calculateServicePrice } from "../../functions/service/calculatePrice.js";
import { updateService } from "../../functions/service/updateService.js";
import { call, db } from "./qa-fixtures.js";

const T = FIRST_TENANT_ID;
const who = {
  customer: { uid: "ZZ-QA-cat-customer", token: { role: "customer", tenantId: T, studioId: null } },
  staff: { uid: "ZZ-QA-cat-staff", token: { role: "studio", tenantId: T, studioId: "ZZ-QA-cat-studio" } },
  admin: { uid: "ZZ-QA-cat-admin", token: { role: "admin", tenantId: T, studioId: null } },
};
const rows = (fixture.live as unknown as Array<Service & { _docId?: string }>).map(({ _docId, ...s }) => ({ ...s, tenantId: T }) as Service);
const SIZES = [...new Set(CAR_SEGMENTS.map((s) => s.value))] as VehicleCategory[];
type Cat = { services: Service[]; displayTotals?: Record<string, number> };

// The suite makes hundreds of price reads in a few seconds; clear the per-user
// rate-limit counters so the limiter (tested elsewhere) does not mask a price check.
async function clearRateLimits() {
  const docs = await db().collection("rateLimits").get();
  await Promise.all(docs.docs.map((d) => d.ref.delete()));
}

const view = (s: Service) => ({
  id: s.id, name: s.name, description: s.description, category: s.category, brand: s.brand,
  basePrice: s.basePrice, priceOnRequest: s.priceOnRequest ?? false,
  vehicleCategoryPricing: [...(s.vehicleCategoryPricing ?? [])].sort((a, b) => a.vehicleCategory.localeCompare(b.vehicleCategory)),
});

beforeAll(async () => {
  await db().collection("catalogueCustomerSnapshots").doc(T).delete();
  const batch = db().batch();
  for (const s of rows) batch.set(db().collection("services").doc(s.id), s);
  await batch.commit();
  await db().collection("customers").doc(who.customer.uid).set({ id: who.customer.uid, tenantId: T, authUid: who.customer.uid, name: "ZZ-QA Catalogue Customer", deletedAt: null });
});

afterAll(async () => {
  const batch = db().batch();
  for (const s of rows) batch.delete(db().collection("services").doc(s.id));
  batch.delete(db().collection("customers").doc(who.customer.uid));
  await batch.commit();
});

describe("QA A: the same catalogue in Admin, Studio and Customer", () => {
  it("A0 the seeded copy covers every part of the menu the owner listed", () => {
    const cats = new Set(rows.filter((r) => r.active).map((r) => r.category));
    for (const needed of ["garage", "washing", "ceramic", "ppf"]) expect(cats.has(needed as Service["category"])).toBe(true);
  });

  it("A1 Studio and Customer get the same services with the same names, descriptions and prices", async () => {
    const cust = await call<Cat>(getServiceCatalogue, who.customer, {});
    const staff = await call<Cat>(getServiceCatalogue, who.staff, {});
    expect(cust.services.length).toBeGreaterThan(10);
    expect(staff.services.map(view)).toEqual(cust.services.map(view));
  });

  it("A2 the admin readback of the published menu matches what Studio and Customer see", async () => {
    const cust = await call<Cat>(getServiceCatalogue, who.customer, {});
    const adminPublished = await call<Cat>(getServiceCatalogue, who.admin, { customerPublication: true });
    expect(adminPublished.services.map(view)).toEqual(cust.services.map(view));
  });

  it("A3 the admin live list agrees with the published menu on name and price for every published service", async () => {
    const cust = await call<Cat>(getServiceCatalogue, who.customer, {});
    const live = await call<Cat>(getServiceCatalogue, who.admin, { includeInactive: true });
    const byId = new Map(live.services.map((s) => [s.id, s]));
    const drift = cust.services.filter((s) => {
      const l = byId.get(s.id);
      return !l || JSON.stringify(view(l)) !== JSON.stringify(view(s));
    }).map((s) => s.name);
    expect(drift).toEqual([]);
  });

  for (const size of SIZES) {
    it(`A4 ${size}: tile price equals the price charged, for customer, staff and admin`, async () => {
      const cust = await call<Cat>(getServiceCatalogue, who.customer, { vehicleCategory: size });
      const tiles = cust.displayTotals ?? {};
      const mismatches: string[] = [];
      for (const s of cust.services) {
        if (s.priceOnRequest || tiles[s.id] === undefined) continue;
        await clearRateLimits();
        for (const [role, a] of Object.entries(who)) {
          const r = await call<{ breakdown: { total: number } }>(calculateServicePrice, a, { serviceId: s.id, vehicleCategory: size });
          if (r.breakdown.total !== tiles[s.id]) mismatches.push(`${s.name} as ${role}: tile ${tiles[s.id]} vs charged ${r.breakdown.total}`);
        }
      }
      expect(mismatches).toEqual([]);
    });
  }

  it("A5 size-priced services quote a price for every car size a customer can pick, including Compact SUV", async () => {
    const cust = await call<Cat>(getServiceCatalogue, who.customer, {});
    const gaps: string[] = [];
    for (const s of cust.services) {
      // PPF films and similar are one fixed price for every car (customerMenu.priceMode "fixed").
      if (s.priceOnRequest || !isSizePriced(s.category) || (s as Service & { customerMenu?: { priceMode?: string } }).customerMenu?.priceMode === "fixed") continue;
      for (const size of SIZES) if (!(s.vehicleCategoryPricing ?? []).some((r) => r.vehicleCategory === size)) gaps.push(`${s.name}: no ${size} price`);
    }
    expect(gaps).toEqual([]);
  });

  it("A6 a direct admin price edit is refused, so the live price cannot drift from the published menu", async () => {
    const target = rows.find((r) => r.active && !r.priceOnRequest)!;
    await expect(call(updateService, who.admin, { serviceId: target.id, basePrice: target.basePrice + 100 })).rejects.toThrow(/publish/i);
    expect((await db().collection("services").doc(target.id).get()).data()!["basePrice"]).toBe(target.basePrice);
  });
});
