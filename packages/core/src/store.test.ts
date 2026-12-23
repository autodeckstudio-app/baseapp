import { describe, it, expect } from "vitest";
import { priceStoreBag, storeOrderNextSteps, customerCanCancelStoreOrder, storeOrderSteps, storeOrderHeadline, spreadStoreDiscount, storeAutoCancelAt, storeExchangeProblem, storeLineValuePaise, type StoreOrderLine, type StoreProduct } from "./store";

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

const line = (linePaise: number, quantity = 1, more: Partial<StoreOrderLine> = {}): StoreOrderLine => ({ productId: `p${linePaise}`, variantId: "v", name: "x", variantLabel: "y", quantity, unitPaise: linePaise / quantity, linePaise, fittedAtStudio: false, ...more });

describe("discount and value of one unit", () => {
  it("spreads a discount to the paisa", () => {
    const lines = spreadStoreDiscount([line(99999), line(50001), line(1)], 10000);
    expect(lines.reduce((s, l) => s + (l.discountPaise ?? 0), 0)).toBe(10000);
    expect(spreadStoreDiscount([line(300), line(700)], 1000).map((l) => l.discountPaise)).toEqual([300, 700]);
    expect(() => spreadStoreDiscount([line(100)], 101)).toThrow();
  });
  it("units add up to exactly what was paid", () => {
    let l = line(100000, 3, { discountPaise: 1 }), sum = 0;
    for (let i = 0; i < 3; i++) { sum += storeLineValuePaise(l, 1); l = { ...l, refundedQty: (l.refundedQty ?? 0) + 1 }; }
    expect(sum).toBe(99999);
  });
});

describe("7-day rules", () => {
  const until = "2026-12-31T00:00:00.000Z", at = Date.parse("2026-12-30T00:00:00.000Z");
  it("an unused, unfitted item the buyer still has can be exchanged until the last day", () => {
    const o = { status: "completed" as const, exchangeUntil: until };
    expect(storeExchangeProblem(o, line(100, 2), 2, at)).toBeNull();
    expect(storeExchangeProblem(o, line(100, 2, { exchangedQty: 1 }), 2, at)).toMatch(/that many/);
    expect(storeExchangeProblem(o, line(100), 1, Date.parse(until) + 1)).toMatch(/over/);
    expect(storeExchangeProblem(o, line(100, 1, { fittedAtStudio: true }), 1, at)).toMatch(/fitted/);
    expect(storeExchangeProblem({ status: "ready" }, line(100), 1, at)).toMatch(/already has/);
  });
  it("an unpaid order at the counter is cancelled 7 days after it was ready, or after its fitting day", () => {
    const o = { status: "ready" as const, paid: false, fulfilment: "collect" as const, fittingDay: null, history: [{ status: "placed" as const, at: "2026-12-01T00:00:00.000Z" }, { status: "ready" as const, at: "2026-12-02T00:00:00.000Z" }] };
    expect(storeAutoCancelAt(o)).toBe("2026-12-09T00:00:00.000Z");
    expect(storeAutoCancelAt({ ...o, fittingDay: "2026-12-10" })).toBe("2026-12-16T18:30:00.000Z");
    expect(storeAutoCancelAt({ ...o, paid: true })).toBeNull();
    expect(storeAutoCancelAt({ ...o, status: "packed" })).toBeNull();
    expect(storeAutoCancelAt({ ...o, fittingJobId: "j" })).toBeNull();
  });
});
