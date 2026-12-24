import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { includedWork } from "./service-includes";
import { visitClash } from "./service-bundles";
import type { Service } from "./types/service";

const rows = (JSON.parse(readFileSync(resolve(__dirname, "../../../apps/customer/test/fixtures/service-menu-20261122.json"), "utf8")) as { services: Service[] }).services;
const s = (name: string) => { const x = rows.find((r) => r.name === name); if (!x) throw new Error(name); return x; };
const pair = (a: string, b: string) => { const hit = includedWork([s(a), s(b)]); return hit ? `${hit.big.name} > ${hit.small.name}` : null; };
const WASHES = ["Regular Wash", "Wash & Wax", "Wash & Seal"];

describe("the same work is never added twice (real menu)", () => {
  it("every ceramic, PPF, colour PPF and wrap already includes the wash, in either order", () => {
    const big = rows.filter((r) => r.category === "ceramic" || r.category === "ppf" || ["Colour PPF", "Wraps"].includes(r.customerMenu?.family ?? ""));
    expect(big.length).toBe(17 + 16 + 1 + 4);
    for (const b of big) for (const w of WASHES) {
      expect(includedWork([b, s(w)])).toMatchObject({ big: { id: b.id }, small: { id: s(w).id } });
      expect(includedWork([s(w), b])).toMatchObject({ big: { id: b.id } });
      expect(visitClash([s(w), b])).toBe(w !== "Regular Wash" ? `${b.name} already includes a wash. For the inside, choose Vacuum & Polish instead of ${w}.` : `${b.name} already includes a wash. ${w} is not needed.`);
    }
  });
  it("other services that include work, from their own descriptions", () => {
    expect(pair("Oil & Filter Service", "Regular Wash")).toBe("Oil & Filter Service > Regular Wash");
    expect(pair("Interior Deep Clean", "Regular Wash")).toBe("Interior Deep Clean > Regular Wash");
    expect(pair("Interior Deep Clean", "Vacuum & Polish")).toBe("Interior Deep Clean > Vacuum & Polish");
    for (const w of ["Wash & Wax", "Wash & Seal"]) expect(pair("Vacuum & Polish", w)).toBe(`${w} > Vacuum & Polish`); // owner, 24 Dec 2026
    for (const x of [...WASHES, "Interior Deep Clean", "Vacuum & Polish"]) expect(pair("Inside & Out Detail", x)).toBe(`Inside & Out Detail > ${x}`);
    for (const x of ["Paint Sealant", "Maintenance Coat"]) expect(pair("Fireball Nano Coat V3", x)).toBe(`Fireball Nano Coat V3 > ${x}`);
    expect(visitClash([s("NAR M1"), s("Inside & Out Detail")])).toContain("choose Interior Deep Clean instead");
  });
  it("real extra work still goes together", () => {
    for (const [a, b] of [["Fireball Nano Coat V3", "NAR M1"], ["Fireball Nano Coat V3", "Interior Deep Clean"], ["NAR M1", "Vacuum & Polish"], ["Oil & Filter Service", "Wash & Wax"], ["Standard film", "Regular Wash"], ["Brake Pads, Shoes, Discs & Drums", "Regular Wash"], ["Brake Pads, Shoes, Discs & Drums", "Brake Fluid Change"], ["Leather", "Interior Deep Clean"], ["Regular Wash", "Paint Sealant"]] as const) {
      expect(visitClash([s(a), s(b)]), `${a} + ${b}`).toBeNull();
      expect(visitClash([s(b), s(a)]), `${b} + ${a}`).toBeNull();
    }
  });
  it("Admin can mark more services; two equal washes are a choice, not one inside the other", () => {
    expect(includedWork([{ ...s("Underbody Coat"), includesExteriorWash: true }, s("Regular Wash")])).toMatchObject({ big: { name: "Underbody Coat" } });
    expect(includedWork([{ ...s("NAR M1") }, { ...s("Underbody Coat"), id: "new-wash", standaloneExteriorWash: true }])).toMatchObject({ small: { id: "new-wash" } });
    expect(pair("Wash & Wax", "Wash & Seal")).toBeNull();
    expect(includedWork([s("Regular Wash")])).toBeNull();
  });
});
