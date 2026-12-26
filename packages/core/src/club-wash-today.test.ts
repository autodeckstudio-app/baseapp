import { describe, expect, it } from "vitest";
import { clubOfferFor, countedWashOver, washThatCounts } from "./club-wash-today.js";

const NOW = Date.parse("2026-12-26T12:00:00Z");
const pb = (main: number, extras: { id: string; name: string; price: number }[] = [], off = 0) => {
  const subtotal = main + extras.reduce((n, a) => n + a.price, 0);
  return { vehicleCategory: "sedan" as const, basePrice: main, scopeAdjustment: 0, addOns: extras, subtotal, membershipDiscount: off || null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0, taxRatePercent: 0, taxDescription: "", tax: 0, total: subtotal - off, currency: "INR" };
};
const wash = (over = {}) => ({ id: "j1", status: "DELIVERED" as const, paymentStatus: "paid" as const, sealedAt: "2026-12-26T09:00:00Z", statusHistory: [], serviceId: "svc-wash-regular", priceBreakdown: pb(60000), totalAmount: 60000, ...over });
const starter = { id: "s", active: true, priceInPaise: 90000, includedWashes: 2, washServiceIds: ["svc-wash-regular"] };

describe("today's wash counts towards a Club plan", () => {
  it("takes off exactly what was paid, so wash plus plan is always the plan price", () => {
    expect(washThatCounts(wash(), starter, NOW)).toEqual({ paise: 60000, toPayPaise: 30000, day: "2026-12-26" });
    expect(washThatCounts(wash({ priceBreakdown: pb(45000), totalAmount: 45000 }), starter, NOW)?.toPayPaise).toBe(45000);
  });
  it("counts the wash alone when other work was done too", () => {
    const job = wash({ serviceId: "svc-polish", lines: [{ serviceId: "svc-polish", name: "P", price: 500000, durationMinutes: 60 }, { serviceId: "svc-wash-regular", name: "W", price: 60000, durationMinutes: 45 }], priceBreakdown: pb(500000, [{ id: "svc-wash-regular", name: "W", price: 60000 }]), totalAmount: 560000 });
    expect(washThatCounts(job, starter, NOW)?.paise).toBe(60000);
  });
  it("counts a car that is ready but not yet collected", () => {
    expect(washThatCounts(wash({ status: "READY_FOR_DELIVERY", sealedAt: null, statusHistory: [{ status: "READY_FOR_DELIVERY", changedAt: "2026-12-26T10:00:00Z", changedBy: "s", notes: null }] }), starter, NOW)?.paise).toBe(60000);
  });
  it.each([
    ["yesterday's wash", { sealedAt: "2026-12-25T09:00:00Z" }],
    ["a wash still being done", { status: "IN_PROGRESS" }],
    ["an unpaid wash that went home", { paymentStatus: "unpaid" }],
    ["a refunded wash", { paymentStatus: "refunded" }],
    ["a gift or free wash", { priceBreakdown: pb(0), totalAmount: 0 }],
    ["a Club wash", { membershipWashUsed: true }],
    ["a Club wash next to paid work", { settlementKind: "membership_covered" }],
    ["a wash already counted", { clubCountedOn: "m1" }],
    ["a visit typed in afterwards", { pastService: { serviceDate: "2026-12-26", enteredAt: "", enteredBy: "", note: null } }],
    ["another service", { serviceId: "svc-wash-wax" }],
  ])("never counts %s", (_n, over) => expect(washThatCounts(wash(over), starter, NOW)).toBeNull());
  it("the day is the studio's day, not the server's", () => {
    expect(washThatCounts(wash({ sealedAt: "2026-12-26T18:00:00Z" }), starter, Date.parse("2026-12-26T18:40:00Z"))).toBeNull(); // 11:30 pm, then 12:10 am
  });
  it("never leaves nothing to pay, and offers the cheapest plan", () => {
    expect(washThatCounts(wash(), { ...starter, priceInPaise: 60000 }, NOW)).toBeNull();
    expect(clubOfferFor(wash(), [{ ...starter, id: "g", priceInPaise: 240000, includedWashes: 6 }, starter, { ...starter, id: "off", active: false, priceInPaise: 70000 }], NOW)).toMatchObject({ plan: { id: "s" }, toPayPaise: 30000, washesLeft: 1 });
  });
  it("a request from the app ends with the day; a sale at the studio does not", () => {
    const w = { jobId: "j", paise: 1, day: "2026-12-25" };
    expect(countedWashOver({ countedWash: { ...w, endsWithDay: true } }, NOW)).toBe(true);
    expect(countedWashOver({ countedWash: { ...w, endsWithDay: false } }, NOW)).toBe(false);
    expect(countedWashOver({}, NOW)).toBe(false);
  });
});
