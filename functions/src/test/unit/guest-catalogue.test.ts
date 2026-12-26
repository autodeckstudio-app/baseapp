import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ limits: [] as any[], reads: [] as string[] }));
vi.mock("../../middleware/rateLimit.js", () => ({ enforcePublicRateLimit: vi.fn(async (req: any, action: string) => { h.limits.push([req.headers["x-forwarded-for"], action]); }), enforceRateLimit: vi.fn(async (subject: any, action: string) => { h.limits.push([subject, action]); }), subjectFrom: (u: any) => ({ uid: u.uid }) }));
// The only thing read here is what is in stock; the services come from the published menu.
vi.mock("firebase-admin/firestore", () => ({ getFirestore: () => ({ collection: (name: string) => { if (name !== "productSupply") throw new Error("guest path must not query services directly"); return { doc: () => ({ get: async () => ({ data: () => ({ tenantId: "automodz", services: { ppf: "order" } }) }) }) }; } }) }));
vi.mock("../../functions/service/getPublicCatalogue.js", () => ({
  readPublicCatalogue: vi.fn(async (tenant: string) => {
    h.reads.push(tenant);
    return {
      tenantId: tenant, publishId: "pub-1", hash: "hash-1", references: [{ key: "r" }],
      services: [
        { id: "wash", category: "washing", basePrice: 60000, currency: "INR", vehicleCategoryPricing: [] },
        { id: "ppf", category: "ppf", basePrice: 10000000, currency: "INR", vehicleCategoryPricing: [{ vehicleCategory: "suv", additionalPricePaise: 2000000, additionalMinutes: 0 }] },
        { id: "wrap", category: "modifications", basePrice: 0, currency: "INR", priceOnRequest: true, vehicleCategoryPricing: [] },
      ],
    };
  }),
}));
import { getServiceCatalogue, catalogueDisplayTotals, GUEST_CATALOGUE_TENANT } from "../../functions/service/getServiceCatalogue.js";
const guest = (data: any = {}): any => ({ data, rawRequest: { headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" } } });
const expectErr = async (p: Promise<unknown>, code: string) => {
  let err: any;
  try { await p; } catch (e: any) { err = e; }
  expect(err, "expected the call to reject").toBeTruthy();
  expect(err.code).toBe(code);
};
beforeEach(() => { h.limits = []; h.reads = []; });

describe("getServiceCatalogue for signed-out visitors", () => {
  it("returns the published customer menu with prices, rate-limited per IP", async () => {
    const out: any = await (getServiceCatalogue as any).run(guest());
    expect(h.reads).toEqual([GUEST_CATALOGUE_TENANT]);
    expect(out.services.map((s: any) => s.id)).toEqual(["wash", "ppf", "wrap"]);
    expect(out.services[0].basePrice).toBe(60000);
    expect(out.supply).toEqual({ ppf: "order" });
    expect(out.cataloguePublication).toEqual({ publishId: "pub-1", hash: "hash-1" });
    expect(out.displayTotals).toBeUndefined();
    expect(h.limits).toEqual([["203.0.113.9, 10.0.0.1", "read.catalogue"]]);
  });
  it("filters by category and prices tiles for a car size with the booking engine", async () => {
    const out: any = await (getServiceCatalogue as any).run(guest({ category: "ppf", vehicleCategory: "suv" }));
    expect(out.services.map((s: any) => s.id)).toEqual(["ppf"]);
    expect(out.displayTotals).toEqual(catalogueDisplayTotals(out.services, "suv"));
    expect(Object.keys(out.displayTotals)).toEqual(["ppf"]);
  });
  it("never prices quote-on-request work", () => {
    expect(catalogueDisplayTotals([{ id: "wrap", category: "modifications", basePrice: 0, currency: "INR", priceOnRequest: true, vehicleCategoryPricing: [] } as any], "sedan")).toEqual({});
  });
  it("keeps staff-only options closed to guests", async () => {
    await expectErr((getServiceCatalogue as any).run(guest({ includeInactive: true })), "unauthenticated");
    await expectErr((getServiceCatalogue as any).run(guest({ customerPublication: true })), "unauthenticated");
    await expectErr((getServiceCatalogue as any).run(guest({ staffPublication: true })), "unauthenticated");
    expect(h.reads).toEqual([]);
  });
  it("rejects unknown fields like any caller", async () => {
    await expectErr((getServiceCatalogue as any).run(guest({ tenantId: "other" })), "invalid-argument");
  });
});
