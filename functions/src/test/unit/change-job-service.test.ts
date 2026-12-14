import { describe, it, expect } from "vitest";
import type { PriceBreakdown } from "@autodeck/core";
import { planServiceChange, serviceMinutes, type ServiceChangeJob, type ServiceChangeService } from "../../lib/job-service-change.js";

const pb = (over: Partial<PriceBreakdown> = {}): PriceBreakdown => ({
  vehicleCategory: "suv", basePrice: 100000, scopeAdjustment: 0, addOns: [{ id: "svc-b", name: "Vacuum", price: 20000 }],
  subtotal: 120000, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0,
  taxRatePercent: 0, taxDescription: "No tax", tax: 0, total: 120000, currency: "INR", ...over,
});
const job = (over: Partial<ServiceChangeJob> = {}): ServiceChangeJob => ({
  serviceId: "svc-a", additionalWorkDelta: 0, priceBreakdown: pb(), estimatedDurationMinutes: 75,
  lines: [{ serviceId: "svc-a", name: "Wash", price: 100000, durationMinutes: 60 }, { serviceId: "svc-b", name: "Vacuum", price: 20000, durationMinutes: 15 }],
  ...over,
});
const ceramic: ServiceChangeService = { id: "svc-c", name: "Ceramic coating", basePrice: 1500000, category: "ceramic", vehicleCategoryPricing: [], estimatedDurationMinutes: 240 };
const ppf: ServiceChangeService = { id: "svc-p", name: "PPF front", basePrice: 4000000, category: "ppf", vehicleCategoryPricing: [{ vehicleCategory: "suv", additionalPricePaise: 1000000, additionalMinutes: 60 }], estimatedDurationMinutes: 480 };

describe("planServiceChange", () => {
  it("refuses the same service", () => {
    expect(() => planServiceChange(job(), { ...ceramic, id: "svc-a" }, {})).toThrow("That is already this job's service.");
  });

  it("prices from the catalogue for this car when no price is typed", () => {
    const flat = planServiceChange(job(), ceramic, {});
    expect(flat.mainLine).toEqual({ serviceId: "svc-c", name: "Ceramic coating", price: 1500000, durationMinutes: 240 });
    expect(flat.priceBreakdown.basePrice).toBe(1500000);
    expect(flat.priceBreakdown.subtotal).toBe(1520000);
    expect(flat.totalAmount).toBe(1520000);
    // Size-priced work follows the car's size rule (SUV uplift).
    const sized = planServiceChange(job(), ppf, {});
    expect(sized.mainLine.price).toBe(5000000);
    expect(sized.priceBreakdown.scopeAdjustment).toBe(0);
    expect(sized.totalAmount).toBe(5020000);
  });

  it("respects a typed price and checks its bounds", () => {
    const p = planServiceChange(job(), ceramic, { pricePaise: 1200000 });
    expect(p.mainLine.price).toBe(1200000);
    expect(p.totalAmount).toBe(1220000);
    expect(p.changes[0]).toMatchObject({ label: "Main service", fromPaise: 100000, toPaise: 1200000 });
    expect(() => planServiceChange(job(), ceramic, { pricePaise: 10.5 })).toThrow(/valid price/);
    expect(() => planServiceChange(job(), ceramic, { pricePaise: -1 })).toThrow(/valid price/);
    expect(() => planServiceChange(job({ lines: [job().lines![0]!], priceBreakdown: pb({ addOns: [], subtotal: 100000, total: 100000 }) }), ceramic, { pricePaise: 50 })).toThrow(/Rs 1 or more/);
  });

  it("recomputes duration from the new service and keeps the extras' minutes", () => {
    expect(planServiceChange(job(), ceramic, {}).estimatedDurationMinutes).toBe(240 + 15);
    expect(planServiceChange(job(), ppf, {}).estimatedDurationMinutes).toBe(480 + 60 + 15);
    expect(serviceMinutes(ppf, "hatchback")).toBe(480);
    // Extra minutes only apply where size also prices the work.
    expect(serviceMinutes({ ...ceramic, vehicleCategoryPricing: [{ vehicleCategory: "suv", additionalPricePaise: 0, additionalMinutes: 30 }] }, "suv")).toBe(240);
  });

  it("preserves extra lines, add-ons and approved extras", () => {
    const p = planServiceChange(job({ additionalWorkDelta: 30000 }), ceramic, {});
    expect(p.lines).toHaveLength(2);
    expect(p.lines[1]).toEqual({ serviceId: "svc-b", name: "Vacuum", price: 20000, durationMinutes: 15 });
    expect(p.priceBreakdown.addOns).toEqual([{ id: "svc-b", name: "Vacuum", price: 20000 }]);
    expect(p.totalAmount).toBe(1520000 + 30000);
    // A job with no lines gets one main line.
    const { lines: _lines, ...noLines } = job();
    expect(planServiceChange(noLines, ceramic, {}).lines).toHaveLength(1);
    expect(() => planServiceChange(job(), { ...ceramic, id: "svc-b" }, {})).toThrow(/already on this job/);
  });

  it("keeps the job's tax snapshot rather than today's rate", () => {
    const taxed = job({ priceBreakdown: pb({ taxRatePercent: 18, taxDescription: "GST 18%", tax: 21600, total: 141600 }) });
    const p = planServiceChange(taxed, ceramic, {});
    expect(p.priceBreakdown.taxRatePercent).toBe(18);
    expect(p.priceBreakdown.taxDescription).toBe("GST 18%");
    expect(p.priceBreakdown.currency).toBe("INR");
    expect(p.priceBreakdown.tax).toBe(Math.round(1520000 * 0.18));
    expect(p.totalAmount).toBe(1520000 + Math.round(1520000 * 0.18));
  });

  it("refuses membership discounts, pickup or drop fees and combined round-off", () => {
    expect(() => planServiceChange(job({ priceBreakdown: pb({ membershipDiscount: 1000 }) }), ceramic, {})).toThrow("Membership discounts are not editable here.");
    expect(() => planServiceChange(job({ priceBreakdown: pb({ membershipDiscountPercent: 10 }) }), ceramic, {})).toThrow("Membership discounts are not editable here.");
    expect(() => planServiceChange(job({ priceBreakdown: pb({ pickupFee: 5000 }) }), ceramic, {})).toThrow(/pickup or drop/);
    expect(() => planServiceChange(job({ priceBreakdown: pb({ roundOffPaise: 0 }) }), ceramic, {})).toThrow(/combined payment/);
  });
});
