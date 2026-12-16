import { describe, it, expect } from "vitest";
import { priceStoreBag, storeOrderNextSteps, customerCanCancelStoreOrder, storeOrderSteps, storeOrderHeadline, type StoreProduct } from "./store";

const scent: StoreProduct = { id: "scent", tenantId: "t", name: "Studio scent No. 1", department: "Scent", blurb: "", pricePaise: 89900, active: true, variants: [{ id: "clip", label: "Vent clip", stock: 3 }, { id: "refill", label: "Refill", stock: 0 }] };
const lights: StoreProduct = { id: "lights", tenantId: "t", name: "Ambient light kit", department: "Mods", blurb: "", pricePaise: 650000, active: true, fittedAtStudio: true, variants: [{ id: "warm", label: "Warm white", stock: 2 }] };
const open = { open: true, deliveryPaise: 9900 };

describe("priceStoreBag", () => {
  it("prices from the server records and charges delivery only for delivery", () => {
    const bag = [{ productId: "scent", variantId: "clip", quantity: 2 }, { productId: "lights", variantId: "warm", quantity: 1 }];
    const collect = priceStoreBag([scent, lights], open, bag, "collect");
    expect(collect).toMatchObject({ ok: true, subtotalPaise: 829800, deliveryPaise: 0, totalPaise: 829800 });
    const deliver = priceStoreBag([scent, lights], open, bag, "deliver");
    expect(deliver).toMatchObject({ ok: true, deliveryPaise: 9900, totalPaise: 839700 });
    if (collect.ok) expect(collect.lines[1]).toMatchObject({ fittedAtStudio: true, linePaise: 650000 });
  });

  it("refuses sold-out, unknown, inactive, duplicate and out-of-range lines", () => {
    expect(priceStoreBag([scent], open, [{ productId: "scent", variantId: "refill", quantity: 1 }], "collect")).toMatchObject({ ok: false, code: "out_of_stock" });
    expect(priceStoreBag([scent], open, [{ productId: "scent", variantId: "clip", quantity: 4 }], "collect")).toMatchObject({ ok: false, code: "out_of_stock" });
    expect(priceStoreBag([scent], open, [{ productId: "x", variantId: "clip", quantity: 1 }], "collect")).toMatchObject({ ok: false, code: "unknown_product" });
    expect(priceStoreBag([{ ...scent, active: false }], open, [{ productId: "scent", variantId: "clip", quantity: 1 }], "collect")).toMatchObject({ ok: false, code: "not_for_sale" });
    expect(priceStoreBag([scent], open, [{ productId: "scent", variantId: "clip", quantity: 1 }, { productId: "scent", variantId: "clip", quantity: 1 }], "collect")).toMatchObject({ ok: false, code: "duplicate_line" });
    expect(priceStoreBag([scent], open, [{ productId: "scent", variantId: "clip", quantity: 0 }], "collect")).toMatchObject({ ok: false, code: "bad_quantity" });
    expect(priceStoreBag([scent], open, [], "collect")).toMatchObject({ ok: false, code: "empty" });
  });

  it("refuses delivery without a valid delivery charge, but still allows collection", () => {
    const line = [{ productId: "scent", variantId: "clip", quantity: 1 }];
    expect(priceStoreBag([scent], { open: true, deliveryPaise: -1 }, line, "deliver")).toMatchObject({ ok: false, code: "no_delivery_charge" });
    expect(priceStoreBag([scent], { open: true, deliveryPaise: -1 }, line, "collect")).toMatchObject({ ok: true, totalPaise: 89900 });
  });
});

describe("order steps", () => {
  it("collect goes placed, packed, ready, completed; delivery goes out for delivery instead of ready", () => {
    expect(storeOrderNextSteps({ status: "placed", fulfilment: "collect" })).toEqual(["packed", "cancelled"]);
    expect(storeOrderNextSteps({ status: "packed", fulfilment: "collect" })).toEqual(["ready", "cancelled"]);
    expect(storeOrderNextSteps({ status: "packed", fulfilment: "deliver" })).toEqual(["out_for_delivery", "cancelled"]);
    expect(storeOrderNextSteps({ status: "completed", fulfilment: "deliver" })).toEqual([]);
    expect(storeOrderNextSteps({ status: "cancelled", fulfilment: "collect" })).toEqual([]);
    expect(storeOrderSteps("deliver").map((s) => s.label)).toEqual(["Placed", "Packed", "On its way", "Delivered"]);
    expect(storeOrderHeadline({ status: "completed", fulfilment: "collect" })).toBe("Collected");
  });

  it("customers can cancel only before packing", () => {
    expect(customerCanCancelStoreOrder({ status: "placed" })).toBe(true);
    expect(customerCanCancelStoreOrder({ status: "packed" })).toBe(false);
  });
});
