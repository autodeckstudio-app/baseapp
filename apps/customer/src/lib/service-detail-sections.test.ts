import { describe, expect, it } from "vitest";
import { serviceFacts, serviceNeighbours, serviceOptions } from "./service-detail-sections";

const svc = (id: string, family: string, price: number, extra: Record<string, unknown> = {}) =>
  ({ id, name: id, category: "ceramic", description: "", active: true, basePrice: price, customerMenu: { home: "paint", family }, ...extra }) as never;

describe("service page sections", () => {
  const a = svc("a", "Ceramic", 100), b = svc("b", "Ceramic", 200), c = svc("c", "PPF", 900), d = svc("d", "PPF", 500), e = svc("e", "PPS", 50, { priceOnRequest: true }), off = svc("off", "Ceramic", 1, { active: false });
  it("options are the same family, active only", () => {
    expect(serviceOptions([a, b, c, off], a).map((x: { id: string }) => x.id)).toEqual(["a", "b"]);
  });
  it("a branded product lists only its own brand", () => {
    const k1 = svc("k1", "Ceramic", 1, { brand: "Kovalent" }), k2 = svc("k2", "Ceramic", 2, { brand: "Kovalent" }), f1 = svc("f1", "Ceramic", 3, { brand: "Fireball" });
    expect(serviceOptions([k1, k2, f1, a], k1).map((x: { id: string }) => x.id)).toEqual(["k1", "k2"]);
  });
  it("neighbours take the cheapest priced service of each other family", () => {
    expect(serviceNeighbours([a, b, c, d, e], a).map((x: { id: string }) => x.id)).toEqual(["d"]);
  });
  it("facts come only from the record", () => {
    expect(serviceFacts({ ...(a as object), brand: "Standard" } as never, 1)).toEqual([]);
    expect(serviceFacts({ ...(a as object), brand: "Kovalent", warrantyLabel: "3 years" } as never, 3).map((f) => f.label)).toEqual(["Listed warranty", "Product brand", "Options"]);
  });
});
