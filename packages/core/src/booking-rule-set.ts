/**
 * The booking and payment rules (owner, 25 and 26 Dec 2026), in one place for the server, all apps and the website.
 *
 * One question decides the path: do we have what this job needs?
 * - We have it: pick a time, pay, come in. The TIME rule covers a late change.
 * - We order it: say yes, pay half, we order, it arrives, then pick a time. The ORDER rule covers a cancel.
 * The two rules are never both used on the same money.
 *
 * Office can change every number. A booking keeps the rules it was made under (`bookingRules`), so a change never
 * reaches someone who already agreed. Pure: nothing is stored or paid here. All money is whole paise.
 */
import { isBiggerService } from "./bigger-work.js";

export interface BookingRuleSet {
  /** Goes up by one each time Office saves. 0 is the set below. */
  version: number;
  /** Washing and detailing: free to move or cancel until this many hours before. */
  dailyFreeHours: number;
  dailyLatePercent: number;
  /** Only on bookings made before these rules: their promise was never more than this. */
  dailyLateMaxPaise?: number;
  /** Protection, garage and modifications. */
  bigFreeHours: number;
  bigLatePercent: number;
  bigLateMaxPaise: number;
  /** Paid now to reserve bigger work that needs no order. Paying in full is always offered too. */
  reservePercent: number;
  /** Paid before we order a product. */
  orderPercent: number;
  /** Work up to this long can always come off a visit free, as long as one service stays. */
  smallWorkMinutes: number;
  /** Changes of time a customer makes in the app without asking. */
  freeMoves: number;
  /** A missed visit, or a product that is here, waits this many days for a time. */
  waitDays: number;
  /** Late or missed visits forgiven before a Club wash counts as used. */
  creditsForgiven: number;
  /** A price we send can be accepted for this many days. */
  priceDays: number;
  /** An order this many days late can be cancelled with everything back. */
  orderLateDays: number;
  /** Small work may finish this many minutes after closing. */
  finishLateMinutes: number;
  dailyNoticeMinutes: number;
  bigNoticeMinutes: number;
  /** Days to tell us about the finish. */
  finishDays: number;
}

export const BOOKING_RULES: Readonly<BookingRuleSet> = {
  version: 0,
  dailyFreeHours: 4, dailyLatePercent: 20,
  bigFreeHours: 24, bigLatePercent: 10, bigLateMaxPaise: 500_000,
  reservePercent: 20, orderPercent: 50,
  smallWorkMinutes: 60, freeMoves: 1, waitDays: 60, creditsForgiven: 1,
  priceDays: 7, orderLateDays: 7,
  finishLateMinutes: 60, dailyNoticeMinutes: 30, bigNoticeMinutes: 180,
  finishDays: 7,
};

/** What Office may type, lowest and highest. The server refuses anything outside. */
export const BOOKING_RULE_LIMITS: Readonly<Record<Exclude<keyof BookingRuleSet, "version" | "dailyLateMaxPaise">, readonly [number, number]>> = {
  dailyFreeHours: [0, 72], dailyLatePercent: [0, 50],
  bigFreeHours: [0, 168], bigLatePercent: [0, 50], bigLateMaxPaise: [0, 5_000_000],
  reservePercent: [10, 100], orderPercent: [10, 100], smallWorkMinutes: [0, 480],
  freeMoves: [0, 5], waitDays: [7, 365], creditsForgiven: [0, 5],
  priceDays: [1, 60], orderLateDays: [0, 60],
  finishLateMinutes: [0, 180], dailyNoticeMinutes: [0, 1440], bigNoticeMinutes: [0, 10_080],
  finishDays: [1, 60],
};

export function bookingRulesProblem(r: BookingRuleSet): keyof BookingRuleSet | null {
  if (!Number.isSafeInteger(r.version) || r.version < 0) return "version";
  for (const key of Object.keys(BOOKING_RULE_LIMITS) as (keyof typeof BOOKING_RULE_LIMITS)[]) {
    const [low, high] = BOOKING_RULE_LIMITS[key], value = r[key];
    if (!Number.isSafeInteger(value) || value < low || value > high) return key;
  }
  return null;
}

/** The rules in force at this studio now. A damaged record never sets a price: the starting set is used. */
export const rulesInForce = (config: { bookingRules?: BookingRuleSet }): BookingRuleSet =>
  config.bookingRules && !bookingRulesProblem(config.bookingRules) ? config.bookingRules : BOOKING_RULES;

/** The rules a booking was made under. One made earlier follows today's rules, and never pays more than it was promised then. */
export const rulesOf = (b: { bookingRules?: BookingRuleSet }): BookingRuleSet => b.bookingRules ?? { ...BOOKING_RULES, dailyLateMaxPaise: 10_000 };

const HOUR = 3_600_000, DAY = 24 * HOUR;
const paise = (n: number): number => Math.max(0, Math.round(n));
const share = (n: number, percent: number): number => Math.round((paise(n) * percent) / 100);

/** One service of a visit, with what the customer pays for it. `ordered`: we ordered its product for this customer. */
export interface RuleLine { category: string | null | undefined; paidPricePaise: number; ordered?: boolean }

export const freeHours = (category: string | null | undefined, r: BookingRuleSet): number => (isBiggerService(category) ? r.bigFreeHours : r.dailyFreeHours);

/** A visit moves as one, so the longest free time on it counts. */
export function moveFreeUntil(lines: readonly Pick<RuleLine, "category">[], scheduledAtMs: number, r: BookingRuleSet): number {
  return scheduledAtMs - Math.max(0, ...lines.map((l) => freeHours(l.category, r))) * HOUR;
}

/** Can the customer move this visit in the app without asking? */
export function canMoveFree(i: { lines: readonly Pick<RuleLine, "category">[]; scheduledAtMs: number; nowMs: number; movesUsed: number; rules: BookingRuleSet }): boolean {
  return i.movesUsed < i.rules.freeMoves && i.nowMs <= moveFreeUntil(i.lines, i.scheduledAtMs, i.rules);
}

/**
 * The time rule: what a late cancel of the whole visit costs. Each service follows its own free time, so a wash is still
 * free on the evening before while the ceramic next to it is not. The highest charge for bigger work is for the visit.
 * An ordered product is left out: its half is settled by the order rule. When AutoDeck cancels there is never a charge.
 * `chargedPaise`: already charged on this visit for a service taken off. It counts towards that highest charge.
 */
export function lateChargePaise(i: { lines: readonly RuleLine[]; scheduledAtMs: number; nowMs: number; by: "customer" | "autodeck"; rules: BookingRuleSet; chargedPaise?: number }): number {
  if (i.by === "autodeck") return 0;
  let daily = 0, big = 0;
  for (const l of i.lines) {
    if (l.ordered || i.nowMs <= i.scheduledAtMs - freeHours(l.category, i.rules) * HOUR) continue;
    if (isBiggerService(l.category)) big += share(l.paidPricePaise, i.rules.bigLatePercent);
    else daily += share(l.paidPricePaise, i.rules.dailyLatePercent);
  }
  return Math.min(daily, i.rules.dailyLateMaxPaise ?? daily) + Math.min(big, Math.max(0, i.rules.bigLateMaxPaise - (i.chargedPaise ?? 0)));
}

/** Paid before we order, up to the next whole rupee. */
export const orderPaymentPaise = (pricePaise: number, r: BookingRuleSet): number =>
  Math.min(paise(pricePaise), Math.ceil((paise(pricePaise) * r.orderPercent) / 10_000) * 100);

export interface OrderEnd {
  by: "customer" | "autodeck";
  /** Office tapped Ordered. Before that nothing was bought. */
  ordered: boolean;
  /** The day we told the customer, if any. */
  expectedAtMs: number | null;
  received: boolean;
  /** What they were asked to pay before we ordered. */
  orderPaidPaise: number;
  nowMs: number;
  rules: BookingRuleSet;
}
/** The order rule: what pays for the product when an order ends. Everything else they paid goes back. */
export function orderChargePaise(i: OrderEnd): number {
  if (i.by === "autodeck" || !i.ordered) return 0;
  const late = !i.received && i.expectedAtMs !== null && i.nowMs > i.expectedAtMs + i.rules.orderLateDays * DAY;
  return late ? 0 : paise(i.orderPaidPaise);
}

/**
 * One service comes off and at least one stays (owner, 26 Dec 2026). Small work comes off free at any time. Longer work held
 * a bay for hours, so late it costs the same as cancelling it alone. An ordered product follows the order rule instead.
 */
export function removalChargePaise(i: { by: "customer" | "autodeck"; line: Pick<RuleLine, "category" | "paidPricePaise"> & { minutes: number }; order: Omit<OrderEnd, "by" | "rules" | "nowMs"> | null; scheduledAtMs: number; nowMs: number; rules: BookingRuleSet; chargedPaise?: number }): number {
  if (i.order) return orderChargePaise({ ...i.order, by: i.by, nowMs: i.nowMs, rules: i.rules });
  return i.line.minutes <= i.rules.smallWorkMinutes ? 0 : lateChargePaise({ ...i, lines: [i.line] });
}

/** Never more than they paid. The rest goes back. */
export function settle(paidPaise: number, chargePaise: number): { chargePaise: number; refundPaise: number } {
  const paid = paise(paidPaise), charge = Math.min(paid, paise(chargePaise));
  return { chargePaise: charge, refundPaise: paid - charge };
}

/** A Club wash after a cancel or a missed visit. No money is ever charged for it. */
export function creditAfter(i: { by: "customer" | "autodeck"; late: boolean; lateBefore: number; rules: Pick<BookingRuleSet, "creditsForgiven"> }): "back" | "forgiven" | "used" {
  if (i.by === "autodeck" || !i.late) return "back";
  return i.lateBefore < i.rules.creditsForgiven ? "forgiven" : "used";
}

/** The last moment to pick a time after a missed visit, or after the product arrived. */
export const waitEndsAt = (sinceMs: number, r: BookingRuleSet): number => sinceMs + r.waitDays * DAY;
/** A price is good till the end of its last day in India, so the app can name the day. */
export const priceGoodTill = (sentAtMs: number, r: BookingRuleSet): number => {
  const india = 5.5 * HOUR;
  return (Math.floor((sentAtMs + r.priceDays * DAY + india) / DAY) + 1) * DAY - india - 1000;
};

/** First miss: a new time, free. After that, or when the days are over, the booking ends. */
export const missedOutcome = (i: { missesBefore: number; waitingSinceMs: number; nowMs: number; rules: BookingRuleSet }): "pick_time" | "ends" =>
  i.missesBefore > 0 || i.nowMs > waitEndsAt(i.waitingSinceMs, i.rules) ? "ends" : "pick_time";

export const earliestStart = (lines: readonly Pick<RuleLine, "category">[], nowMs: number, r: BookingRuleSet): number =>
  nowMs + (lines.some((l) => isBiggerService(l.category)) ? r.bigNoticeMinutes : r.dailyNoticeMinutes) * 60_000;

/** Work that comes in near closing: done in hours, finished the same night, or it carries on in the morning. */
export function eveningPlan(i: { startMs: number; minutes: number; closesMs: number; big: boolean; rules: BookingRuleSet }): "in_hours" | "finish_tonight" | "next_day" {
  const end = i.startMs + i.minutes * 60_000;
  if (end <= i.closesMs) return "in_hours";
  return !i.big && end <= i.closesMs + i.rules.finishLateMinutes * 60_000 ? "finish_tonight" : "next_day";
}

/** Customers read an amount and a reason, never a percentage or "we keep" (owner, 26 Dec 2026). */
export const CHARGE_REASON = {
  time: "Your bay and team were reserved for this time",
  order: "This pays for the product ordered for your car",
} as const;
