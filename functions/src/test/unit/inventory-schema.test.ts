import { describe, expect, it } from "vitest";
import { recordInventoryTxnSchema } from "../../schemas/inventory.js";

describe("recordInventoryTxnSchema direction", () => {
  const ok = (v: object) => recordInventoryTxnSchema.safeParse(v).success;
  it("usage and wastage only take stock out", () => {
    expect(ok({ itemId: "i", type: "USAGE", qtyDelta: -2, refType: "job", refId: "j1" })).toBe(true);
    expect(ok({ itemId: "i", type: "USAGE", qtyDelta: 2 })).toBe(false);
    expect(ok({ itemId: "i", type: "WASTAGE", qtyDelta: 1 })).toBe(false);
  });
  it("a purchase only brings stock in", () => {
    expect(ok({ itemId: "i", type: "PURCHASE", qtyDelta: 5 })).toBe(true);
    expect(ok({ itemId: "i", type: "PURCHASE", qtyDelta: -5 })).toBe(false);
  });
  it("an adjustment may go either way", () => {
    expect(ok({ itemId: "i", type: "ADJUSTMENT", qtyDelta: -5 })).toBe(true);
    expect(ok({ itemId: "i", type: "ADJUSTMENT", qtyDelta: 5 })).toBe(true);
  });
  it("a job link needs the job", () => {
    expect(ok({ itemId: "i", type: "USAGE", qtyDelta: -1, refType: "job" })).toBe(false);
  });
});
