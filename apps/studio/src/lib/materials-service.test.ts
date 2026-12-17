import { describe, expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
import { parseQty, usesForJob } from "./materials-service";
import type { InventoryItem, InventoryTxn } from "@autodeck/core";

const item = { id: "film", name: "PPF film", unit: "FT" } as InventoryItem;
const txn = (p: Partial<InventoryTxn>) => ({ id: "t", itemId: "film", type: "USAGE", qtyDelta: -10, refType: "job", refId: "j1", createdAt: "2026-12-15T10:00:00Z", ...p }) as InventoryTxn;

describe("materials on a job", () => {
  it("keeps only this job's stock-outs", () => {
    const out = usesForJob([txn({}), txn({ refId: "j2" }), txn({ type: "PURCHASE", qtyDelta: 50 }), txn({ type: "WASTAGE", qtyDelta: -2 })], [item], "j1");
    expect(out).toEqual([
      { itemId: "film", name: "PPF film", unit: "FT", qty: 10, wasted: false, at: "2026-12-15T10:00:00Z" },
      { itemId: "film", name: "PPF film", unit: "FT", qty: 2, wasted: true, at: "2026-12-15T10:00:00Z" },
    ]);
  });
  it("reads a typed amount", () => {
    expect(parseQty("12")).toBe(12);
    expect(parseQty("2,5")).toBe(2.5);
    expect(parseQty("0")).toBeNull();
    expect(parseQty("-3")).toBeNull();
    expect(parseQty("abc")).toBeNull();
  });
});
