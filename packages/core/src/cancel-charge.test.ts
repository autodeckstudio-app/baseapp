import { describe, expect, it } from "vitest";
import { BOOKING_RULES, type BookingRuleSet } from "./booking-rule-set.js";
import { bookingVisitCharge, cancelTerms, type ChargedBooking } from "./cancel-charge.js";
import type { PriceBreakdown } from "./types/index.js";

const H = 3_600_000, at = Date.parse("2027-01-08T04:30:00Z");
const pb = (o: Partial<PriceBreakdown>) => ({ basePrice: 0, subtotal: 0, pickupFee: 0, dropFee: 0, membershipDiscount: null, taxRatePercent: 0, addOns: [], ...o }) as unknown as PriceBreakdown;
const booking = (o: Partial<ChargedBooking>, rules: BookingRuleSet | null = BOOKING_RULES): ChargedBooking => ({ serviceId: "main", totalAmount: 0, priceBreakdown: pb({}), ...(rules ? { bookingRules: rules } : {}), ...o }) as ChargedBooking;
const terms = (b: ChargedBooking, categories: string[], hours: number) => cancelTerms(b, { categories, scheduledAtMs: at, nowMs: at - hours * H });

describe("late charge of a booking", () => {
  it("is on the discounted work with its tax, never on pickup or drop", () => {
    const b = booking({ priceBreakdown: pb({ subtotal: 107_500, pickupFee: 2_500, dropFee: 5_000, membershipDiscount: 10_000, taxRatePercent: 18 }) });
    expect(terms(b, ["ceramic"], 23)).toMatchObject({ bigger: true, free: false, serviceTotalPaise: 106_200, feePaise: 10_620, freeUntilMs: at - 24 * H });
    expect(terms(b, ["ceramic"], 24)).toMatchObject({ free: true, feePaise: 0 });
  });
  it("a booking made before the rules never pays more than it was promised", () => {
    const wash = booking({ priceBreakdown: pb({ subtotal: 210_000 }) }, null), film = booking({ priceBreakdown: pb({ subtotal: 11_500_000 }) }, null);
    expect(terms(wash, ["washing"], 1).feePaise).toBe(10_000);
    expect(terms(film, ["ppf"], 1).feePaise).toBe(500_000);
    expect(terms({ ...wash, bookingRules: BOOKING_RULES }, ["washing"], 1).feePaise).toBe(42_000);
  });
  it("when AutoDeck asked for a new time, letting it go is free while it waits, and the rules return with the new time", () => {
    const b = booking({ priceBreakdown: pb({ subtotal: 2_000_000 }), movedByUs: true, waitingSince: "2027-01-08T02:00:00Z" });
    expect(terms(b, ["ceramic"], 1)).toMatchObject({ free: true, feePaise: 0 });
    expect(terms({ ...b, waitingSince: null }, ["ceramic"], 1).feePaise).toBe(200_000);
  });
  it("in a visit with several services each follows its own free time", () => {
    const b = booking({
      priceBreakdown: pb({ basePrice: 2_000_000, subtotal: 2_060_000, addOns: [{ id: "wash", name: "Wash", price: 60_000 }] as never }),
      lines: [{ serviceId: "main", name: "Ceramic", price: 2_000_000, durationMinutes: 360, category: "ceramic" }, { serviceId: "wash", name: "Wash", price: 60_000, durationMinutes: 45, category: "washing" }],
    });
    expect(terms(b, ["ceramic", "washing"], 25).feePaise).toBe(0);
    expect(terms(b, ["ceramic", "washing"], 10).feePaise).toBe(200_000);
    expect(terms(b, ["ceramic", "washing"], 1).feePaise).toBe(212_000);
  });
  it("without a price snapshot the total counts, and nothing breaks on an unknown kind", () => {
    expect(terms(booking({ totalAmount: 50_000, priceBreakdown: undefined as never }), [], 1).feePaise).toBe(10_000);
  });
});

it("says the charge of the visit being booked, before it is booked", () => {
  const services = [{ id: "main", name: "Ceramic", category: "ceramic", durationMinutes: 360 }, { id: "wash", name: "Wash", category: "washing", durationMinutes: 45 }];
  const breakdown = pb({ basePrice: 2_000_000, subtotal: 2_060_000, total: 2_060_000, addOns: [{ id: "wash", name: "Wash", price: 60_000 }] as never });
  expect(bookingVisitCharge({ rules: BOOKING_RULES, breakdown, serviceId: "main", services })).toEqual({ freeHours: 24, chargePaise: 212_000 });
  expect(bookingVisitCharge({ rules: BOOKING_RULES, breakdown: null, serviceId: "wash", services: services.slice(1) })).toEqual({ freeHours: 4, chargePaise: 0 });
});
