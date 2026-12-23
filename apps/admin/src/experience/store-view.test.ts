import { describe, it, expect } from "vitest";
import { storeDraftToInput } from "./StoreView";

const blankRow = { id: null, label: "", stock: "", sku: "", barcode: "" };
const base = { name: "Vent scent", department: "Scent" as const, blurb: "", price: "899", active: true, fittedAtStudio: false, limited: "", rows: [{ ...blankRow, label: "Vent clip", stock: "5" }] };

describe("store item form", () => {
  it("sends paise and makes ids for new options", () => {
    const r = storeDraftToInput(base);
    expect(r).toEqual({ input: { name: "Vent scent", department: "Scent", blurb: "", pricePaise: 89900, active: true, variants: [{ id: "vent-clip", label: "Vent clip", openingStock: 5, barcode: "" }], fittedAtStudio: false } });
  });
  it("keeps existing option ids and only marks mods as fitted", () => {
    const r = storeDraftToInput({ ...base, productId: "p1", department: "Scent", fittedAtStudio: true, rows: [{ ...blankRow, id: "clip", label: "Clip", stock: "2", sku: "CL-1" }, { ...blankRow, label: "Clip", stock: "1", barcode: "890" }] });
    // An existing size never sends a count, so saving an item cannot undo a sale.
    expect("input" in r && r.input.variants).toEqual([{ id: "clip", label: "Clip", sku: "CL-1", barcode: "" }, { id: "clip-2", label: "Clip", openingStock: 1, barcode: "890" }]);
    expect("input" in r && r.input.fittedAtStudio).toBe(false);
  });
  it("says what to fix", () => {
    expect(storeDraftToInput({ ...base, name: "A" })).toEqual({ error: "Add a name." });
    expect(storeDraftToInput({ ...base, price: "0.5" })).toEqual({ error: "Add a price of at least ₹1." });
    expect(storeDraftToInput({ ...base, rows: [{ ...blankRow, label: "Clip", stock: "two" }] })).toEqual({ error: "Stock for Clip must be a whole number." });
  });
});
