/**
 * The one calculation for a late cancel, used by every app and every server path (time rule, booking-rule-set.ts).
 * It is on the price of the work. Pickup and drop are never part of it.
 */
import { freeHours, lateChargePaise, moveFreeUntil, rulesOf, type BookingRuleSet, type RuleLine } from "./booking-rule-set.js";
import { isBiggerService, isBiggerVisit } from "./bigger-work.js";
import { removalFeesPaise } from "./combined-checkout.js";
import { linePaidPaise } from "./remove-service.js";
import { orderEndChargePaise, orderHasNoTime } from "./product-order.js";
import type { Booking } from "./types/booking.js";

export type ChargedBooking = Pick<Booking, "bookingRules" | "serviceId" | "lines" | "priceBreakdown" | "totalAmount" | "order" | "waitingSince" | "movedByUs"> & { durationMinutes?: number };
export interface CancelTerms {
  bigger: boolean;
  /** Free to move or cancel until this moment. */
  freeUntilMs: number;
  free: boolean;
  feePaise: number;
  /** The part of it that pays for a product we ordered (product-order.ts). */
  orderPaise: number;
  serviceTotalPaise: number;
}

function serviceTotal(b: Pick<Booking, "priceBreakdown" | "totalAmount">): number {
  const pb = b.priceBreakdown as Booking["priceBreakdown"] | undefined;
  if (!pb) return Math.max(0, b.totalAmount || 0);
  const service = pb.subtotal - (pb.pickupFee || 0) - (pb.dropFee || 0) - (pb.membershipDiscount ?? 0);
  if (!Number.isSafeInteger(service) || service < 0) return Math.max(0, b.totalAmount || 0);
  return service + Math.round((service * (pb.taxRatePercent || 0)) / 100);
}

/** What each part of the visit costs the customer. A booking saved without a kind per service counts as one job. */
function chargeLines(b: ChargedBooking, categories: ReadonlyArray<string | null | undefined>, workPaise: number): RuleLine[] {
  const lines = b.lines ?? [];
  if (lines.length > 1 && lines.every((l) => l.category) && b.priceBreakdown) {
    const priced = lines.map((l) => ({ category: l.category, paise: linePaidPaise(b.priceBreakdown, b.serviceId, l.serviceId) }));
    const all = priced.reduce((n, l) => n + l.paise, 0), big = priced.filter((l) => isBiggerService(l.category)).reduce((n, l) => n + l.paise, 0);
    if (all > 0) {
      const bigPaise = Math.round((workPaise * big) / all), kind = priced.find((l) => isBiggerService(l.category))?.category, daily = priced.find((l) => !isBiggerService(l.category))?.category;
      return [...(kind ? [{ category: kind, paidPricePaise: bigPaise }] : []), ...(daily ? [{ category: daily, paidPricePaise: workPaise - bigPaise }] : [])];
    }
  }
  return [{ category: categories.find((c) => isBiggerService(c)) ?? categories.find(Boolean) ?? "washing", paidPricePaise: workPaise }];
}

/** Each service with its own price, the ones we order a product for marked. */
function ownLines(b: ChargedBooking): (RuleLine & { minutes: number })[] {
  const rate = b.priceBreakdown.taxRatePercent || 0;
  return (b.lines ?? []).map((l) => {
    const net = linePaidPaise(b.priceBreakdown, b.serviceId, l.serviceId);
    return { category: l.category, paidPricePaise: net + Math.round((net * rate) / 100), minutes: l.durationMinutes, ordered: b.order?.items.some((x) => x.serviceId === l.serviceId) ?? false };
  });
}

/** `othersGoOn` and `chargedPaise` (late charges already on the visit) are for one booking of a joined visit. */
export function cancelTerms(b: ChargedBooking, i: { categories: ReadonlyArray<string | null | undefined>; scheduledAtMs: number; nowMs: number; othersGoOn?: boolean; chargedPaise?: number }): CancelTerms {
  const rules = rulesOf(b), serviceTotalPaise = serviceTotal(b), taken = b.priceBreakdown ? removalFeesPaise(b.priceBreakdown) : 0;
  // A product we ordered follows the order rule and leaves the time rule. While the order has no time yet, nothing can be late.
  // When we asked for the new time ourselves, letting it go costs nothing, the product we ordered included.
  const ours = Boolean(b.movedByUs && b.waitingSince), orderPaise = b.order && !ours ? orderEndChargePaise(b, i.nowMs) : 0, noTime = ours || orderHasNoTime(b);
  let lines: RuleLine[] = b.order ? ownLines(b) : chargeLines(b, i.categories, Math.max(0, serviceTotalPaise - taken));
  // One booking of a joined visit, and the visit goes on: small work comes off free, as it does from a booking of its own.
  if (i.othersGoOn) lines = (b.lines?.length ?? 0) > 1 && b.lines?.every((l) => l.category) ? ownLines(b).filter((l) => l.minutes > rules.smallWorkMinutes) : (b.durationMinutes ?? Infinity) > rules.smallWorkMinutes ? lines : [];
  const freeUntilMs = noTime ? i.nowMs : moveFreeUntil(lines, i.scheduledAtMs, rules);
  const latePaise = noTime ? 0 : lateChargePaise({ lines, scheduledAtMs: i.scheduledAtMs, nowMs: i.nowMs, by: "customer", rules, chargedPaise: taken + (i.chargedPaise ?? 0) });
  return {
    bigger: isBiggerVisit(lines.map((l) => l.category)),
    freeUntilMs, free: i.nowMs <= freeUntilMs && orderPaise === 0, serviceTotalPaise, orderPaise,
    // The charge for a service taken off earlier is already agreed. It stays, and counts towards the highest charge of the visit.
    feePaise: taken + orderPaise + latePaise,
  };
}

/** Said before a visit is booked: its free time, and what a late change of this very visit would cost. */
export function bookingVisitCharge(i: { rules: BookingRuleSet; breakdown: Booking["priceBreakdown"] | null; serviceId: string; services: readonly { id: string; name: string; category: string; durationMinutes: number }[] }): { freeHours: number; chargePaise: number } {
  const hours = Math.max(0, ...i.services.map((s) => freeHours(s.category, i.rules)));
  if (!i.breakdown || !i.services.length) return { freeHours: hours, chargePaise: 0 };
  const lines = i.services.map((s) => ({ serviceId: s.id, name: s.name, category: s.category, price: 0, durationMinutes: s.durationMinutes }));
  return { freeHours: hours, chargePaise: cancelTerms({ bookingRules: i.rules, serviceId: i.serviceId, lines, priceBreakdown: i.breakdown, totalAmount: i.breakdown.total }, { categories: i.services.map((s) => s.category), scheduledAtMs: 0, nowMs: 1 }).feePaise };
}
