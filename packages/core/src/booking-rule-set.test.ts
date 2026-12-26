import { describe, expect, it } from "vitest";
import { rulesInForce, BOOKING_RULES as R, bookingRulesProblem, canMoveFree, creditAfter, earliestStart, eveningPlan, lateChargePaise, missedOutcome, moveFreeUntil, orderChargePaise, orderPaymentPaise, removalChargePaise, settle, waitEndsAt } from "./booking-rule-set.js";

const H = 3_600_000, D = 24 * H, at = Date.parse("2027-01-08T04:30:00Z");
const wash = { category: "washing", paidPricePaise: 100_000 }, ceramic = { category: "ceramic", paidPricePaise: 2_000_000 }, film = { category: "ppf", paidPricePaise: 11_500_000 };
const late = (lines: Parameters<typeof lateChargePaise>[0]["lines"], hours: number, by: "customer" | "autodeck" = "customer") => lateChargePaise({ lines, scheduledAtMs: at, nowMs: at - hours * H, by, rules: R });

describe("time rule", () => {
  it("is free until 4 hours before a wash, then 20%", () => { expect(late([wash], 4)).toBe(0); expect(late([wash], 3.9)).toBe(20_000); });
  it("is free until 24 hours before bigger work, then 10%", () => { expect(late([ceramic], 24)).toBe(0); expect(late([ceramic], 23)).toBe(200_000); });
  it("never charges more than 5,000 rupees for bigger work, however many services", () => { expect(late([film], 1)).toBe(500_000); expect(late([film, ceramic], 1)).toBe(500_000); });
  it("lets each service follow its own free time", () => { expect(late([wash, ceramic], 10)).toBe(200_000); expect(late([wash, ceramic], 1)).toBe(220_000); });
  it("leaves an ordered product to the order rule", () => expect(late([{ ...film, ordered: true }, wash], 1)).toBe(20_000));
  it("costs nothing when AutoDeck cancels, also after the booked time", () => { expect(late([wash, film], 1, "autodeck")).toBe(0); expect(late([film], -2, "autodeck")).toBe(0); });
  it("still applies after the booked time has passed", () => expect(late([wash], -5)).toBe(20_000));
});

describe("moving", () => {
  it("uses the longest free time on the visit", () => { expect(moveFreeUntil([wash, ceramic], at, R)).toBe(at - 24 * H); expect(moveFreeUntil([wash], at, R)).toBe(at - 4 * H); });
  it("is free once", () => {
    const go = (movesUsed: number, hours: number) => canMoveFree({ lines: [wash], scheduledAtMs: at, nowMs: at - hours * H, movesUsed, rules: R });
    expect([go(0, 5), go(1, 5), go(0, 3)]).toEqual([true, false, false]);
  });
});

describe("order rule", () => {
  const order = { ordered: true, expectedAtMs: at, received: false, orderPaidPaise: 5_750_000 };
  const end = (o: Partial<Parameters<typeof orderChargePaise>[0]>) => orderChargePaise({ by: "customer", nowMs: at, rules: R, ...order, ...o });
  it("asks for half, up to the next whole rupee", () => { expect(orderPaymentPaise(11_500_000, R)).toBe(5_750_000); expect(orderPaymentPaise(100_100, R)).toBe(50_100); expect(orderPaymentPaise(0, R)).toBe(0); });
  it("gives everything back before we ordered", () => expect(end({ ordered: false })).toBe(0));
  it("pays for the product once we ordered", () => expect(end({})).toBe(5_750_000));
  it("gives everything back when AutoDeck cancels, even after ordering or receiving", () => { expect(end({ by: "autodeck" })).toBe(0); expect(end({ by: "autodeck", received: true })).toBe(0); });
  it("gives everything back when the order is more than 7 days late", () => { expect(end({ nowMs: at + 7 * D })).toBe(5_750_000); expect(end({ nowMs: at + 7 * D + 1 })).toBe(0); });
  it("does not count as late once the product is here", () => expect(end({ nowMs: at + 30 * D, received: true })).toBe(5_750_000));
  it("small work always comes off free; longer work costs late what cancelling it alone costs; an ordered product follows the order rule", () => {
    const off = (line: { category: string; paidPricePaise: number; minutes: number }, hours: number, o: typeof order | null = null, by: "customer" | "autodeck" = "customer") => removalChargePaise({ by, line, order: o, scheduledAtMs: at, nowMs: at - hours * H, rules: R });
    const big = { ...ceramic, minutes: 360 };
    expect(off({ ...wash, minutes: 60 }, 1)).toBe(0);
    expect(off({ ...wash, minutes: 240 }, 1)).toBe(20_000);
    expect(off(big, 25)).toBe(0);
    expect(off(big, 1)).toBe(200_000);
    expect(off(big, 1, null, "autodeck")).toBe(0);
    expect(off(big, 100, order)).toBe(5_750_000);
    expect(off(big, 1, order, "autodeck")).toBe(0);
  });
});

describe("money back", () => {
  it("never charges more than was paid", () => { expect(settle(400_000, 500_000)).toEqual({ chargePaise: 400_000, refundPaise: 0 }); expect(settle(2_000_000, 200_000)).toEqual({ chargePaise: 200_000, refundPaise: 1_800_000 }); });
});

describe("Club wash", () => {
  const after = (o: object) => creditAfter({ by: "customer", late: true, lateBefore: 0, rules: R, ...o });
  it("goes back in time, is forgiven once, then counts as used", () => expect([after({ late: false, lateBefore: 4 }), after({}), after({ lateBefore: 1 })]).toEqual(["back", "forgiven", "used"]));
  it("always goes back when AutoDeck cancels", () => expect(after({ by: "autodeck", lateBefore: 3 })).toBe("back"));
});

describe("missed visit", () => {
  const out = (missesBefore: number, days: number) => missedOutcome({ missesBefore, waitingSinceMs: at, nowMs: at + days * D, rules: R });
  it("waits 60 days the first time and ends the second", () => { expect([out(0, 1), out(0, 60), out(0, 61), out(1, 0)]).toEqual(["pick_time", "pick_time", "ends", "ends"]); expect(waitEndsAt(at, R)).toBe(at + 60 * D); });
});

describe("late in the day", () => {
  const closes = Date.parse("2026-12-28T15:30:00Z");
  const plan = (minutesBefore: number, minutes: number, big = false) => eveningPlan({ startMs: closes - minutesBefore * 60_000, minutes, closesMs: closes, big, rules: R });
  it("finishes a wash at 8:50 pm the same night", () => expect(plan(10, 45)).toBe("finish_tonight"));
  it("stops at one hour after closing", () => { expect(plan(0, 60)).toBe("finish_tonight"); expect(plan(0, 61)).toBe("next_day"); });
  it("carries bigger work over to the morning", () => { expect(plan(60, 360, true)).toBe("next_day"); expect(plan(360, 360, true)).toBe("in_hours"); });
  it("needs a little notice", () => { expect(earliestStart([wash], at, R)).toBe(at + 30 * 60_000); expect(earliestStart([wash, film], at, R)).toBe(at + 3 * H); });
});

describe("what Office may type", () => {
  it("accepts the starting set and names the first field that is out of range", () => {
    expect(bookingRulesProblem(R)).toBeNull();
    expect(bookingRulesProblem({ ...R, bigLatePercent: 80 })).toBe("bigLatePercent");
    expect(bookingRulesProblem({ ...R, waitDays: 7.5 })).toBe("waitDays");
  });
  it("uses what Office saved, and the starting set when that is missing or damaged", () => {
    const saved = { ...R, version: 3, waitDays: 45 };
    expect(rulesInForce({ bookingRules: saved })).toBe(saved);
    expect(rulesInForce({})).toBe(R);
    expect(rulesInForce({ bookingRules: { ...saved, bigLatePercent: 900 } })).toBe(R);
  });
});
