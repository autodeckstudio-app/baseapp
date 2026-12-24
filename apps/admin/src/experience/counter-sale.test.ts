import { describe, expect, it, vi } from "vitest";
vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
import type { StoreProduct } from "@autodeck/core";
import { emptySale, saleToInput } from "./SellPanel";
import { linesTotal, payInput } from "./store-parts";
import { findStoreItems, itemByCode } from "../lib/store-admin";

const tee: StoreProduct = { id: "tee", tenantId: "t", name: "AutoDeck tee", department: "Clothing", blurb: "", pricePaise: 99900, active: true, variants: [{ id: "m", label: "Medium", stock: 2, sku: "TEE-M", barcode: "8901" }, { id: "l", label: "Large", stock: 0, sku: "TEE-L", barcode: null }] };
const kit: StoreProduct = { ...tee, id: "kit", name: "Light kit", fittedAtStudio: true, variants: [{ id: "one", label: "One", stock: 1, sku: "KIT" }] };
const lines = [{ productId: "tee", variantId: "m", quantity: 2 }];

describe("counter sale", () => {
  it("finds items by words and by the exact printed code", () => {
    const all = findStoreItems([tee, kit, { ...tee, id: "old", active: false }], "");
    expect(all.map((i) => i.name)).toEqual(["AutoDeck tee, Medium", "AutoDeck tee, Large", "Light kit"]);
    expect(findStoreItems([tee, kit], "tee large").map((i) => i.key)).toEqual(["tee:l"]);
    expect(findStoreItems([tee, kit], "", false).map((i) => i.productId)).not.toContain("kit");
    expect(itemByCode(all, " 8901 ")?.key).toBe("tee:m");
    expect(itemByCode(all, "tee-l")?.key).toBe("tee:l");
    expect(itemByCode(all, "")).toBeUndefined();
  });
  it("sends the sale, and says what to fix", () => {
    const total = linesTotal([tee, kit], lines);
    expect(total).toBe(199800);
    expect(saleToInput(emptySale(), 0)).toEqual({ error: "Add an item." });
    expect(saleToInput({ ...emptySale(), lines, discount: "100" }, total)).toEqual({ error: "Say why the price is lower." });
    expect(saleToInput({ ...emptySale(), lines, discount: "2000", reason: "Prize" }, total)).toEqual({ error: "The discount is more than the price." });
    expect(saleToInput({ ...emptySale(), lines, discount: "100", reason: "Regular", name: " Asha ", phone: "98250 00000", pay: { method: "upi_manual", reference: " 12 " } }, total)).toEqual({
      totalPaise: 189800, input: { lines, buyerName: "Asha", buyerPhone: "9825000000", discountPaise: 10000, discountReason: "Regular", payment: { method: "upi_manual", reference: "12" } },
    });
    expect(saleToInput({ ...emptySale(), lines, discount: "1998", reason: "Prize" }, total).input).not.toHaveProperty("payment");
    expect(payInput({ method: "cash", reference: "left over" })).toEqual({ method: "cash" });
  });
});
