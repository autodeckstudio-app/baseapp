/**
 * Work we must order a product for (owner, 25 and 26 Dec 2026). An order is a booking without a time: half is paid, we
 * order, the product arrives, and only then does the customer pick a time. Until then it holds no bay (`waitingSince`).
 * Payment, cancel, refund, bill and moving are the ones every booking uses. Pure: nothing is stored or paid here.
 */
import { orderChargePaise, orderPaymentPaise, rulesOf, type BookingRuleSet } from "./booking-rule-set.js";
import { nearestRupeePaise, type CombinedPaymentSnapshot } from "./combined-checkout.js";
import { linePaidPaise } from "./remove-service.js";
import type { Booking } from "./types/booking.js";

export type OrderItemState = "to_order" | "ordered" | "here" | "unavailable";
/** `booked`: everything is here and a time is picked. `ended`: cancelled, or no time was picked in the days of its rules. */
export type OrderStep = OrderItemState | "booked" | "ended";

export interface OrderItem {
  serviceId: string;
  name: string;
  state: OrderItemState;
  /** The day we expect it, YYYY-MM-DD at the studio. */
  expectedDate: string | null;
  orderedAt: string | null;
  hereAt: string | null;
  /** It arrived damaged, wrong or half, and is on the way again. */
  problem?: boolean;
}
export interface BookingOrder { step: OrderStep; items: OrderItem[] }

type Ordered = Pick<Booking, "order" | "waitingSince">;

/** The slowest product decides: times open when everything is here. */
export function orderStep(items: readonly Pick<OrderItem, "state">[]): OrderItemState {
  return (["unavailable", "to_order", "ordered"] as const).find((s) => items.some((i) => i.state === s)) ?? "here";
}

/** An order that never had a time yet, so none can be late or missed. After a time was picked it is a booking like any other. */
export const orderHasNoTime = (b: Ordered): boolean => Boolean(b.order && b.waitingSince && b.order.step !== "booked");
/** No time was ever picked: an order, or a free check we gave. One they missed or we moved did have a time. */
export const noTimeYet = (b: Ordered & Pick<Booking, "checkOf" | "missCount" | "movedByUs">): boolean =>
  orderHasNoTime(b) || Boolean(b.checkOf && b.waitingSince && !b.missCount && !b.movedByUs);
/** Everything is here and the customer can pick a time. */
export const orderIsHere = (b: Ordered): boolean => orderHasNoTime(b) && b.order?.step === "here";
/** The product is not here yet: no time can be picked. */
export const orderOnItsWay = (b: Ordered): boolean => orderHasNoTime(b) && !orderIsHere(b);

/** The day the last product is expected, when every one has a day. */
export function orderExpected(items: readonly Pick<OrderItem, "state" | "expectedDate">[]): string | null {
  const open = items.filter((i) => i.state !== "here");
  return open.length && open.every((i) => i.expectedDate) ? open.map((i) => i.expectedDate as string).sort().at(-1) ?? null : null;
}

/** The end of that day in Ahmedabad (UTC+05:30, no daylight saving). */
export const dayEndMs = (date: string): number => Date.parse(`${date}T23:59:59+05:30`);
export const orderIsLate = (i: Pick<OrderItem, "state" | "expectedDate">, nowMs: number): boolean => i.state === "ordered" && Boolean(i.expectedDate) && nowMs > dayEndMs(i.expectedDate as string);

/** What is paid before we order. The rest is paid before the car is taken home. */
export function orderPayment(totalPaise: number, rules: BookingRuleSet): CombinedPaymentSnapshot {
  const total = nearestRupeePaise(totalPaise), payNow = orderPaymentPaise(total, rules);
  if (payNow <= 0) throw Error("An order needs a price.");
  return { version: 3, choice: "advance20", totalPaise: total, payNowPaise: payNow, balancePaise: total - payNow, heldAdvancePaise: payNow };
}

/** What pays for the products if this order ends now. Everything else they paid goes back. */
export function orderEndChargePaise(b: Pick<Booking, "order" | "bookingRules" | "serviceId" | "priceBreakdown" | "totalAmount"> & { lines?: readonly { serviceId: string }[] | undefined }, nowMs: number, only?: string): number {
  const rules = rulesOf(b), pb = b.priceBreakdown;
  return (b.order?.items ?? []).filter((i) => !only || i.serviceId === only).reduce((n, i) => {
    const line = linePaidPaise(pb, b.serviceId, i.serviceId);
    const price = (b.lines?.length ?? 1) < 2 ? b.totalAmount : line + Math.round((line * (pb.taxRatePercent || 0)) / 100);
    return n + orderChargePaise({
      by: "customer", ordered: i.state === "ordered" || i.state === "here", received: i.state === "here",
      expectedAtMs: i.expectedDate ? dayEndMs(i.expectedDate) : null, orderPaidPaise: orderPaymentPaise(price, rules), nowMs, rules,
    });
  }, 0);
}

export interface Vendor {
  id: string;
  tenantId: string;
  name: string;
  phone: string | null;
  /** The brands they supply, as written on our menu. */
  brands: string[];
  /** How long they usually take, in days. */
  usualDays: number | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** One product we sell and buy from a vendor, counted in cars (doc id = its service). Office only: it holds what it costs us. */
export interface ProductStock {
  id: string;
  tenantId: string;
  name: string;
  /** Enough for this many cars is on the shelf. */
  cars: number;
  /** Of those, promised to a booking. */
  held: number;
  tellMeAt: number;
  vendorId: string | null;
  /** paise, for one car */
  costPaise: number | null;
  /** The earliest last date on the shelf, YYYY-MM-DD. */
  lastDate: string | null;
  /** Ordered for the shelf, not for one customer. */
  onTheWay: { cars: number; expectedDate: string | null; orderedAt: string } | null;
  /** Orders that ended after we bought the product. If someone else takes it, the Office can give some of the half back. */
  spare: { bookingId: string }[];
  updatedAt: string;
}

/** What customers may know: we have it, or we order it. Never the count. */
export type Supply = "stock" | "order";
export const freeCars = (s: Pick<ProductStock, "cars" | "held">): number => Math.max(0, s.cars - s.held);
export const supplyOf = (s: Pick<ProductStock, "cars" | "held">): Supply => (freeCars(s) > 0 ? "stock" : "order");
export const runningLow = (s: Pick<ProductStock, "cars" | "held" | "tellMeAt" | "onTheWay">): boolean => !s.onTheWay && freeCars(s) <= s.tellMeAt;
