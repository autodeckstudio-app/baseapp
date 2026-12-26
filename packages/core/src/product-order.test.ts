import { describe, expect, it } from "vitest";
import { BOOKING_RULES } from "./booking-rule-set.js";
import { cancelTerms } from "./cancel-charge.js";
import { checkedCombinedPayment } from "./combined-checkout.js";
import { isBookingMissed, needsNewTime } from "./constants.js";
import { bookedTimePassed } from "./arrival-policy.js";
import { freeCars, noTimeYet, orderExpected, orderIsLate, orderPayment, orderStep, supplyOf, type OrderItem } from "./product-order.js";
import { removalTerms } from "./remove-service.js";
import type { Booking } from "./types/booking.js";

const R = (n: number) => n * 100;
const item = (o: Partial<OrderItem> = {}): OrderItem => ({ serviceId: "film", name: "Premium film", state: "to_order", expectedDate: null, orderedAt: null, hereAt: null, ...o });
const now = Date.parse("2027-01-04T06:00:00Z");

/** Film at 1,15,001 with a wash at 600, ordered on 4 January. */
function order(items: OrderItem[], o: Partial<Booking> = {}): Booking {
  const total = R(115_601), step = orderStep(items);
  return {
    status: "CONFIRMED", serviceId: "film", scheduledAt: "2027-01-04T06:00:00Z", waitingSince: "2027-01-04T06:00:00Z", totalAmount: total,
    lines: [{ serviceId: "film", name: "Premium film", price: R(115_001), durationMinutes: 480, category: "ppf" }, { serviceId: "wash", name: "Wash", price: R(600), durationMinutes: 45, category: "washing" }],
    priceBreakdown: { basePrice: R(115_001), scopeAdjustment: 0, addOns: [{ id: "wash", name: "Wash", price: R(600) }], subtotal: total, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0, taxRatePercent: 0, taxDescription: "", tax: 0, total, currency: "INR", vehicleCategory: "suv" },
    combinedPayment: orderPayment(total, BOOKING_RULES), order: { step, items }, bookingRules: BOOKING_RULES, cancelCategories: ["ppf", "washing"], ...o,
  } as Booking;
}
const cancelFee = (b: Booking, at = now) => cancelTerms(b, { categories: ["ppf", "washing"], scheduledAtMs: Date.parse(b.scheduledAt), nowMs: at });

describe("ordering a product for a car", () => {
  it("asks for half, up to the next rupee, and every payment check accepts it", () => {
    const p = orderPayment(R(115_001), BOOKING_RULES);
    expect([p.payNowPaise, p.balancePaise]).toEqual([R(57_501), R(57_500)]);
    expect(checkedCombinedPayment(p, R(115_001))).toEqual(p);
  });
  it("waits for the slowest product", () => {
    expect(orderStep([item({ state: "here" }), item({ state: "ordered" })])).toBe("ordered");
    expect(orderStep([item({ state: "here" }), item({ state: "unavailable" })])).toBe("unavailable");
    expect(orderExpected([item({ state: "ordered", expectedDate: "2027-01-09" }), item({ state: "ordered", expectedDate: "2027-01-12" })])).toBe("2027-01-12");
    expect(orderExpected([item({ state: "ordered", expectedDate: "2027-01-09" }), item()])).toBeNull();
  });
  it("gives everything back before we ordered, and when the product is not available", () => {
    expect(cancelFee(order([item()]))).toMatchObject({ feePaise: 0, free: true });
    expect(cancelFee(order([item({ state: "unavailable" })])).feePaise).toBe(0);
  });
  it("keeps half of the ordered product only: the wash next to it goes back, and no time charge is added", () => {
    const fee = R(57_501);
    expect(cancelFee(order([item({ state: "ordered", expectedDate: "2027-01-09" })]))).toMatchObject({ feePaise: fee, orderPaise: fee, free: false });
    expect(cancelFee(order([item({ state: "here" })])).feePaise).toBe(fee);
    // A time was picked and it is an hour away: the film stays on the order rule, the wash is on its own late charge.
    const booked = order([item({ state: "here" })], { waitingSince: null, scheduledAt: "2027-01-04T07:00:00Z" });
    expect(cancelFee(booked).feePaise).toBe(fee + R(120));
  });
  it("gives everything back once the order is more than 7 days late", () => {
    const b = order([item({ state: "ordered", expectedDate: "2027-01-09" })]);
    expect(cancelFee(b, Date.parse("2027-01-16T12:00:00Z")).feePaise).toBe(R(57_501));
    expect(cancelFee(b, Date.parse("2027-01-16T19:00:00Z")).feePaise).toBe(0);
    expect(orderIsLate(item({ state: "ordered", expectedDate: "2027-01-09" }), Date.parse("2027-01-10T06:00:00Z"))).toBe(true);
  });
  it("is never missed or late while it waits, and asks for a time only when everything is here", () => {
    const later = now + 90 * 86_400_000, waiting = order([item({ state: "ordered" })]);
    expect([isBookingMissed(waiting, later), needsNewTime(waiting, later), bookedTimePassed(waiting, null, later)]).toEqual([false, false, false]);
    expect(needsNewTime(order([item({ state: "here" })]), now)).toBe(true);
  });
  it("charges the half when the ordered service itself is taken off", () => {
    const b = order([item({ state: "here" })], { waitingSince: null, scheduledAt: "2027-02-04T07:00:00Z" });
    const t = (serviceId: string) => removalTerms({ ...b, lines: b.lines ?? [] }, { serviceId, by: "customer", paidPaise: b.combinedPayment?.payNowPaise ?? 0, scheduledAtMs: Date.parse(b.scheduledAt), nowMs: now });
    expect(t("film").feePaise).toBe(R(57_501));
    expect(t("wash").feePaise).toBe(0);
  });
});

describe("what customers may know about the shelf", () => {
  it("counts what is promised as gone", () => {
    expect([freeCars({ cars: 2, held: 1 }), supplyOf({ cars: 2, held: 1 }), supplyOf({ cars: 1, held: 1 }), supplyOf({ cars: 0, held: 1 })]).toEqual([1, "stock", "order", "order"]);
  });
});

it("a free check has no time until one is picked; one they missed did have a time", () => {
  const check = { checkOf: "j", waitingSince: "2026-12-26T10:00:00Z" };
  expect(noTimeYet(check)).toBe(true);
  expect(noTimeYet({ ...check, missCount: 1 })).toBe(false);
  expect(noTimeYet({ checkOf: "j", waitingSince: null })).toBe(false);
  expect(noTimeYet({ waitingSince: check.waitingSince })).toBe(false);
});
