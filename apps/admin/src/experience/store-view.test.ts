import { describe, it, expect } from "vitest";
import { storeDraftToInput } from "./StoreView";

const base = { name: "Vent scent", department: "Scent" as const, blurb: "", price: "899", active: true, fittedAtStudio: false, rows: [{ id: null, label: "Vent clip", stock: "5" }] };

describe("store item form", () => {
  it("sends paise and makes ids for new options", () => {
    const r = storeDraftToInput(base);
    expect(r).toEqual({ input: { name: "Vent scent", department: "Scent", blurb: "", pricePaise: 89900, active: true, variants: [{ id: "vent-clip", label: "Vent clip", stock: 5 }], fittedAtStudio: false } });
  });
  it("keeps existing option ids and only marks mods as fitted", () => {
    const r = storeDraftToInput({ ...base, productId: "p1", department: "Scent", fittedAtStudio: true, rows: [{ id: "clip", label: "Clip", stock: "2" }, { id: null, label: "Clip", stock: "1" }] });
    expect("input" in r && r.input.variants.map((v) => v.id)).toEqual(["clip", "clip-2"]);
    expect("input" in r && r.input.fittedAtStudio).toBe(false);
  });
  it("says what to fix", () => {
    expect(storeDraftToInput({ ...base, name: "A" })).toEqual({ error: "Add a name." });
    expect(storeDraftToInput({ ...base, price: "0.5" })).toEqual({ error: "Add a price of at least ₹1." });
    expect(storeDraftToInput({ ...base, rows: [{ id: null, label: "Clip", stock: "two" }] })).toEqual({ error: "Stock for Clip must be a whole number." });
  });
});
