import { describe, it, expect } from "vitest";
import { applyPriceEdit, type PriceEditJob, type PriceEditApproval } from "../../lib/job-price-override.js";
import type { PriceBreakdown } from "@autodeck/core";

const pb = (over: Partial<PriceBreakdown> = {}): PriceBreakdown => ({
  vehicleCategory: "suv", basePrice: 100000, scopeAdjustment: 0, addOns: [{ id: "svc-b", name: "Vacuum", price: 20000 }],
  subtotal: 120000, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0,
  taxRatePercent: 0, taxDescription: "No tax", tax: 0, total: 120000, currency: "INR", ...over,
});
const job = (over: Partial<PriceEditJob> = {}): PriceEditJob => ({
  serviceId: "svc-a", totalAmount: 120000, additionalWorkDelta: 0, priceBreakdown: pb(),
  lines: [{ serviceId: "svc-a", name: "Wash", price: 100000, durationMinutes: 60 }, { serviceId: "svc-b", name: "Vacuum", price: 20000, durationMinutes: 15 }],
  ...over,
});
const extra = (over: Partial<PriceEditApproval> = {}): PriceEditApproval => ({ id: "ap1", status: "approved", quantity: 2, unitPrice: 30000, priceImpact: 60000, originalAmount: 120000, ...over });

describe("applyPriceEdit", () => {
  it("raises the main line and keeps totals consistent", () => {
    const r = applyPriceEdit(job(), [], { mainPaise: 150000 });
    expect(r.priceBreakdown.subtotal).toBe(170000);
    expect(r.priceBreakdown.total).toBe(170000);
    expect(r.totalAmount).toBe(170000);
    expect(r.lines?.[0]?.price).toBe(150000);
    expect(r.lines?.[1]?.price).toBe(20000);
  });
  it("lowers an add-on", () => {
    const r = applyPriceEdit(job(), [], { addOns: [{ id: "svc-b", pricePaise: 5000 }] });
    expect(r.totalAmount).toBe(105000);
    expect(r.priceBreakdown.addOns[0]?.price).toBe(5000);
    expect(r.lines?.[1]?.price).toBe(5000);
  });
  it("edits an approved extra: it resets to re-approval and leaves the total until then", () => {
    const j = job({ totalAmount: 180000, additionalWorkDelta: 60000 });
    const r = applyPriceEdit(j, [extra()], { extras: [{ approvalId: "ap1", unitPaise: 10000 }] });
    expect(r.additionalWorkDelta).toBe(0);
    expect(r.totalAmount).toBe(120000);
    expect(r.resetApprovals[0]).toEqual({ id: "ap1", unitPrice: 10000, priceImpact: 20000, originalAmount: 120000, newTotal: 140000, previousUnitPrice: 30000 });
  });
  it("keeps untouched approved extras in the total while a re-priced one resets", () => {
    const j = job({ totalAmount: 210000, additionalWorkDelta: 90000 });
    const other = extra({ id: "ap2", quantity: 1, unitPrice: 30000, priceImpact: 30000 });
    const r = applyPriceEdit(j, [extra(), other], { extras: [{ approvalId: "ap1", unitPaise: 10000 }] });
    expect(r.additionalWorkDelta).toBe(30000);
    expect(r.totalAmount).toBe(150000);
    expect(r.resetApprovals[0]?.originalAmount).toBe(150000);
    expect(r.resetApprovals[0]?.newTotal).toBe(170000);
  });
  it("applies tax and rupee round-off like a new checkout", () => {
    const j = job({ priceBreakdown: pb({ roundOffPaise: 0, taxRatePercent: 18, tax: 21600, total: 141600 }), totalAmount: 141600 });
    const r = applyPriceEdit(j, [], { mainPaise: 100050 });
    expect(r.priceBreakdown.subtotal).toBe(120050);
    expect(r.priceBreakdown.tax).toBe(21609);
    expect(r.priceBreakdown.total % 100).toBe(0);
    expect(r.priceBreakdown.total).toBe(r.priceBreakdown.subtotal + r.priceBreakdown.tax + (r.priceBreakdown.roundOffPaise ?? 0));
  });
  it("rejects no-op, unknown add-on, bad money, unreconciled approvals and free jobs", () => {
    expect(() => applyPriceEdit(job(), [], { mainPaise: 100000 })).toThrow("No price was changed");
    expect(() => applyPriceEdit(job(), [], { addOns: [{ id: "nope", pricePaise: 1 }] })).toThrow("not on this job");
    expect(() => applyPriceEdit(job(), [], { mainPaise: 10.5 })).toThrow();
    expect(() => applyPriceEdit(job(), [], { mainPaise: -1 })).toThrow();
    expect(() => applyPriceEdit(job(), [extra()], { mainPaise: 90000 })).toThrow("reconcile");
    expect(() => applyPriceEdit(job(), [], { mainPaise: 0, addOns: [{ id: "svc-b", pricePaise: 0 }] })).toThrow("Rs 1 or more");
  });
  it("refuses membership discounts and transport fees", () => {
    expect(() => applyPriceEdit(job({ priceBreakdown: pb({ membershipDiscount: 100, membershipDiscountPercent: 10 }) }), [], { mainPaise: 1000 })).toThrow("Membership");
    expect(() => applyPriceEdit(job({ priceBreakdown: pb({ pickupFee: 10000 }) }), [], { mainPaise: 1000 })).toThrow("pickup or drop");
  });
});
