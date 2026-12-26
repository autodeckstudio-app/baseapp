import { describe, expect, it } from "vitest";
import { BOOKING_RULES } from "./booking-rule-set.js";
import { cancelTerms } from "./cancel-charge.js";
import { checkedCombinedPayment, roundedCombinedCheckoutAmounts, type CombinedPaymentSnapshot } from "./combined-checkout.js";
import { linePaidPaise, removalProblem, removalTerms, removedFromPayment, splitRemovalRefund } from "./remove-service.js";
import type { PriceBreakdown } from "./types/index.js";

const H = 3_600_000, at = Date.parse("2027-01-08T04:30:00Z");
const CERAMIC = { serviceId: "ceramic", name: "Ceramic", price: 2_000_000, durationMinutes: 360, category: "ceramic" };
const VACUUM = { serviceId: "vacuum", name: "Vacuum & Polish", price: 30_000, durationMinutes: 45, category: "detailing" };
const WASH = { serviceId: "wash", name: "Regular Wash", price: 60_000, durationMinutes: 45, category: "washing" };
type Line = typeof CERAMIC;

function booking(lines: Line[], choice: "advance20" | "full" = "full", o: Partial<PriceBreakdown> = {}) {
  const [main, ...rest] = lines as [Line, ...Line[]], subtotal = lines.reduce((n, l) => n + l.price, 0), total = subtotal - (o.membershipDiscount ?? 0);
  const priceBreakdown = { basePrice: main.price, scopeAdjustment: 0, addOns: rest.map((l) => ({ id: l.serviceId, name: l.name, price: l.price })), subtotal, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0, taxRatePercent: 0, tax: 0, total, roundOffPaise: 0, ...o } as unknown as PriceBreakdown;
  return { bookingRules: BOOKING_RULES, serviceId: main.serviceId, lines, priceBreakdown, totalAmount: total, combinedPayment: roundedCombinedCheckoutAmounts(total, choice) };
}
const off = (b: ReturnType<typeof booking>, serviceId: string, hours: number, paidPaise: number, by: "customer" | "autodeck" = "customer") =>
  removalTerms(b, { serviceId, by, paidPaise, scheduledAtMs: at, nowMs: at - hours * H });

describe("taking one service off a booking", () => {
  it("small work comes off free, even an hour before", () => {
    const b = booking([CERAMIC, VACUUM]), t = off(b, "vacuum", 1, 2_030_000);
    expect(t).toMatchObject({ free: true, freeUntilMs: null, feePaise: 0, refundPaise: 30_000, totalPaise: 2_000_000, duePaise: 0 });
  });
  it("the owner's example: ceramic for 20,000 taken off late costs 2,000 and 18,000 goes back", () => {
    const b = booking([CERAMIC, VACUUM]), t = off(b, "ceramic", 10, 2_030_000);
    expect(t).toMatchObject({ free: false, freeUntilMs: at - 24 * H, feePaise: 200_000, refundPaise: 1_800_000, totalPaise: 230_000 });
    expect(t.after.serviceId).toBe("vacuum");
    expect(t.after.lines).toEqual([VACUUM]);
    expect(t.after.breakdown).toMatchObject({ basePrice: 30_000, subtotal: 230_000, total: 230_000, addOns: [{ id: "late_fee:ceramic", name: "Cancellation charge, Ceramic", price: 200_000 }] });
    expect(off(b, "ceramic", 25, 2_030_000)).toMatchObject({ free: true, feePaise: 0, refundPaise: 2_000_000, totalPaise: 30_000 });
  });
  it("is never charged when AutoDeck takes it off, or when nothing was paid", () => {
    const b = booking([CERAMIC, VACUUM]);
    expect(off(b, "ceramic", 1, 2_030_000, "autodeck")).toMatchObject({ feePaise: 0, refundPaise: 2_000_000 });
    expect(off(b, "ceramic", 1, 0)).toMatchObject({ feePaise: 0, refundPaise: 0, totalPaise: 30_000, duePaise: 30_000 });
  });
  it("an advance stays and pays the smaller bill first; only what is over it goes back", () => {
    const b = booking([CERAMIC, VACUUM], "advance20"), paid = 406_000;
    const early = off(b, "ceramic", 48, paid);
    expect(early).toMatchObject({ refundPaise: 376_000, totalPaise: 30_000, duePaise: 0 });
    expect(early.after.payment).toMatchObject({ choice: "advance20", heldAdvancePaise: paid, payNowPaise: 30_000, balancePaise: 0 });
    const small = off(b, "vacuum", 1, paid);
    expect(small).toMatchObject({ refundPaise: 0, totalPaise: 2_000_000, duePaise: 1_594_000 });
    for (const t of [early, small]) expect(() => checkedCombinedPayment(t.after.payment as CombinedPaymentSnapshot, t.totalPaise)).not.toThrow();
  });
  it("the highest charge is for the visit: a second service off, or the rest cancelled, never goes above it", () => {
    const PPF = { serviceId: "ppf", name: "Film", price: 9_500_000, durationMinutes: 480, category: "ppf" }, BIG = { ...CERAMIC, price: 4_500_000 };
    const b = booking([PPF, BIG, WASH]), first = off(b, "ceramic", 1, 14_060_000);
    expect(first.feePaise).toBe(450_000);
    const left = { ...b, serviceId: first.after.serviceId, lines: first.after.lines as Line[], priceBreakdown: first.after.breakdown, totalAmount: first.totalPaise, combinedPayment: first.after.payment as CombinedPaymentSnapshot };
    expect(off(left, "ppf", 1, first.totalPaise).feePaise).toBe(50_000);
    expect(cancelTerms(left, { categories: ["ppf", "washing"], scheduledAtMs: at, nowMs: at - H }).feePaise).toBe(450_000 + 50_000 + 12_000);
  });
  it("a free Club wash that comes off gives no money back, and the discount goes with it", () => {
    const b = booking([WASH, CERAMIC], "full", { membershipDiscount: 60_000 });
    expect(linePaidPaise(b.priceBreakdown, "wash", "wash")).toBe(0);
    const t = off(b, "wash", 1, 2_000_000);
    expect(t).toMatchObject({ pricePaise: 0, feePaise: 0, refundPaise: 0, totalPaise: 2_000_000 });
    expect(t.after.breakdown).toMatchObject({ membershipDiscount: null, basePrice: 2_000_000, addOns: [] });
    expect(off(b, "ceramic", 48, 2_000_000)).toMatchObject({ refundPaise: 2_000_000, totalPaise: 0 });
  });
  it("with tax the charge on the bill is the charge that was shown", () => {
    const b = booking([CERAMIC, VACUUM], "full", { taxRatePercent: 18, tax: 365_400, total: 2_395_400 });
    const t = off({ ...b, combinedPayment: roundedCombinedCheckoutAmounts(2_395_400, "full") }, "ceramic", 1, 2_395_400);
    expect(t).toMatchObject({ pricePaise: 2_360_000, feePaise: 236_000, totalPaise: 236_000 + 35_400 });
    expect(t.refundPaise + t.totalPaise).toBe(2_395_400);
  });
  it("an advance that was never paid is worked out again on the smaller bill", () => {
    expect(off(booking([CERAMIC, VACUUM], "advance20"), "vacuum", 48, 0).after.payment).toEqual(roundedCombinedCheckoutAmounts(2_000_000, "advance20"));
  });
  it("keeps at least one service", () => {
    expect(() => off(booking([CERAMIC]), "ceramic", 48, 0)).toThrow("Keep at least one service.");
    expect(() => off(booking([CERAMIC, WASH]), "other", 48, 0)).toThrow("not on this booking");
  });
});

it("money goes back to the latest payment first, the advance last, and is remembered per payment", () => {
  const entries = splitRemovalRefund([{ paymentId: "adv", keptPaise: 400_000, advance: true }, { paymentId: "bal", keptPaise: 1_600_000, advance: false }], 1_800_000);
  expect(entries.map((e) => [e.paymentId, e.returnPaise])).toEqual([["bal", 1_600_000], ["adv", 200_000]]);
  const b = { serviceRemovals: [{ entries: [{ ...entries[1], returnedPaise: 200_000, requestId: "rr_adv_1" }] }] } as never;
  expect(removedFromPayment(b, "adv")).toEqual({ owedPaise: 200_000, returnedPaise: 200_000, requestIds: ["rr_adv_1"] });
  expect(() => splitRemovalRefund([], 1)).toThrow();
});

it("says plainly why a service cannot come off", () => {
  const b = { status: "CONFIRMED", lines: [CERAMIC, WASH], scheduledAt: new Date(at).toISOString() } as never;
  const ask = (o: object, by: "customer" | "admin" = "customer", jobStatus = "PENDING_VEHICLE", nowMs = at - H) => removalProblem({ ...(b as object), ...o } as never, { by, jobStatus, nowMs });
  expect(ask({})).toBeNull();
  expect(ask({}, "customer", "PENDING_VEHICLE", at)).toMatch(/time has started/);
  expect(ask({}, "admin", "VEHICLE_RECEIVED", at + H)).toBeNull();
  expect(ask({}, "customer", "VEHICLE_RECEIVED")).toMatch(/our team/);
  expect(ask({}, "admin", "IN_PROGRESS")).toMatch(/Work has started/);
  expect(ask({ lines: [WASH] })).toMatch(/only one service/);
  expect(ask({ visitId: "v" })).toMatch(/bigger visit/);
  expect(ask({ quoteStatus: "approved" })).toMatch(/agreed price/);
  expect(ask({ giftId: "g" })).toMatch(/gift/);
  expect(ask({ waitingSince: "x" })).toMatch(/new time first/);
  expect(ask({ status: "CANCELLED" })).toMatch(/cannot be changed/);
});
