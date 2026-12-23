import { describe, expect, it } from "vitest";
import type { StoreOrder } from "@autodeck/core";
import { storeBillAmounts } from "../../lib/store-money.js";

const line = (name: string, unitPaise: number, quantity: number) => ({ productId: name, variantId: "one", name, variantLabel: "One size", quantity, unitPaise, linePaise: unitPaise * quantity, fittedAtStudio: false });
const order = (o: Partial<StoreOrder>) => ({ lines: [line("Tee", 99900, 2), line("Cap", 49999, 1)], discountPaise: 0, deliveryPaise: 0, totalPaise: 249799, ...o }) as StoreOrder;
const off = { taxRatePercent: 0, taxDescription: "" }, gst = { taxRatePercent: 18, taxDescription: "GST" };

describe("store bill", () => {
  const cases: [string, StoreOrder][] = [
    ["plain", order({})],
    ["with delivery", order({ deliveryPaise: 9900, totalPaise: 259699 })],
    ["with a discount", order({ discountPaise: 10001, totalPaise: 239798 })],
    ["free", order({ discountPaise: 249799, totalPaise: 0 })],
    ["an exchange", order({ exchangeOf: { orderId: "o", number: "AD-S-1", creditPaise: 99900 }, totalPaise: 149899 })],
  ];
  it.each(cases)("%s: lines, discount and tax always add up to what was paid", (_n, o) => {
    for (const tax of [off, gst]) {
      const b = storeBillAmounts(o, tax);
      expect(b.total).toBe(o.totalPaise);
      expect(b.lineItems.reduce((s, l) => s + l.total, 0)).toBe(b.subtotal);
      expect(b.subtotal - b.discount + b.tax).toBe(b.total);
      expect(b.tax).toBeGreaterThanOrEqual(0);
      expect(b.discount).toBeGreaterThanOrEqual(0);
    }
  });
  it("shows 18% inside the price once GST is on, and none before", () => {
    expect(storeBillAmounts(order({ lines: [line("Tee", 118000, 1)], totalPaise: 118000 }), gst)).toMatchObject({ subtotal: 100000, tax: 18000 });
    expect(storeBillAmounts(order({}), off)).toMatchObject({ subtotal: 249799, tax: 0, discount: 0, discountDescription: null });
  });
});
