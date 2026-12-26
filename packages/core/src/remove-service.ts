import { orderEndChargePaise } from "./product-order.js";
import { moveFreeUntil, removalChargePaise, rulesOf } from "./booking-rule-set.js";
import type { Booking, PriceBreakdown } from "./types/booking.js";
import { combinedCheckoutAmounts, REMOVAL_FEE_PREFIX, removalFeesPaise, roundedCombinedBreakdown, roundedCombinedCheckoutAmounts, type CombinedPaymentSnapshot } from "./combined-checkout.js";

/** One service taken off a booking that goes on with the rest. */
export interface ServiceRemoval {
  id: string;
  serviceId: string;
  name: string;
  /** paise: what this service cost on the bill */
  pricePaise: number;
  /** paise: the cancellation charge that stays on the bill (booking-rule-set.ts, removalChargePaise) */
  feePaise: number;
  /** paise: what goes back to the customer */
  refundPaise: number;
  /** The online payments the money goes back to. */
  entries: { paymentId: string; returnPaise: number; returnedPaise: number; requestId: string | null }[];
  status: "none" | "awaiting_admin" | "approved" | "returned";
  removedAt: string;
  removedBy: "customer" | "admin";
  approvedBy: string | null;
  approvedAt: string | null;
}

type Line = NonNullable<Booking["lines"]>[number];

/** What the customer really pays for one line: the main one after its Club discount or free wash. */
export function linePaidPaise(pb: PriceBreakdown, mainId: string, serviceId: string): number {
  const extras = pb.addOns ?? []; // absent on the oldest bookings
  if (serviceId !== mainId) return extras.find((a) => a.id === serviceId)?.price ?? 0;
  const others = extras.reduce((n, a) => n + a.price, 0);
  return Math.max(0, pb.subtotal - others - pb.pickupFee - pb.dropFee - (pb.membershipDiscount ?? 0));
}

type Removable = Pick<Booking, "status" | "lines" | "scheduledAt" | "visitId" | "giftId" | "waitingSince" | "priceOnRequest" | "requiresPriceApproval" | "inspectionQuoteId" | "quoteStatus">;

/** Why a service cannot come off this booking right now, in words for the person asking. Null when it can. The apps show the button by this, the server checks it again. */
export function removalProblem(b: Removable & { quoteJourneyId?: string | null }, i: { by: "customer" | "admin"; jobStatus: string | null; joined?: boolean; nowMs: number }): string | null {
  if (b.status !== "CONFIRMED") return "This booking cannot be changed now.";
  if ((b.lines ?? []).length < 2) return "There is only one service on this booking. Cancel the booking to let it go.";
  if (b.visitId || i.joined) return i.by === "admin" ? "This booking is joined with another one. Cancel that one instead." : "This booking is part of a bigger visit. Message us and we will change it for you.";
  if (b.quoteJourneyId || b.priceOnRequest || b.requiresPriceApproval || b.inspectionQuoteId || b.quoteStatus) return i.by === "admin" ? "This booking has an agreed price. Send a new price instead." : "This booking has an agreed price. Message us and we will change it for you.";
  if (b.giftId) return "A gift pays for this booking. Cancel it and the gift goes back.";
  if (b.waitingSince) return "Pick a new time first, then take the service off.";
  if (i.jobStatus && !["PENDING_VEHICLE", "STANDBY", "VEHICLE_RECEIVED"].includes(i.jobStatus)) return "Work has started, so this cannot come off here.";
  if (i.by === "customer" && (i.jobStatus !== "PENDING_VEHICLE" || Date.parse(b.scheduledAt) <= i.nowMs)) return "Your booked time has started. Tell our team at the studio.";
  return null;
}

export interface RemovalTerms {
  serviceId: string;
  name: string;
  /** paise: what the service cost, with its tax */
  pricePaise: number;
  /** Nothing is charged: small work, or still in its free time. */
  free: boolean;
  /** Longer work comes off free until this moment. Null for small work, which is free at any time. */
  freeUntilMs: number | null;
  /** paise, with tax */
  feePaise: number;
  refundPaise: number;
  /** paise: the bill of what stays */
  totalPaise: number;
  /** paise: still to pay for what stays */
  duePaise: number;
  after: { serviceId: string; lines: Line[]; breakdown: PriceBreakdown; payment: CombinedPaymentSnapshot | null };
}

/**
 * One service comes off and the rest goes on: the charge, the new bill and what goes back. `paidPaise` is what the
 * customer has paid and not been given back. Nobody who has not paid is charged, and nobody is charged more than they paid.
 */
export function removalTerms(b: Pick<Booking, "bookingRules" | "serviceId" | "priceBreakdown" | "combinedPayment" | "order" | "totalAmount" | "waitingSince" | "movedByUs"> & { lines: readonly Line[] }, i: { serviceId: string; by: "customer" | "autodeck"; paidPaise: number; scheduledAtMs: number; nowMs: number }): RemovalTerms {
  // We could not take the car on its day: nothing the customer lets go now is charged.
  const by = b.movedByUs && b.waitingSince ? "autodeck" : i.by;
  const line = b.lines.find((l) => l.serviceId === i.serviceId);
  if (!line) throw Error("That service is not on this booking.");
  const rules = rulesOf(b), rate = b.priceBreakdown.taxRatePercent || 0, net = linePaidPaise(b.priceBreakdown, b.serviceId, i.serviceId);
  const pricePaise = net + Math.round((net * rate) / 100), ordered = b.order?.items.some((x) => x.serviceId === i.serviceId) ?? false, small = !ordered && line.durationMinutes <= rules.smallWorkMinutes;
  // The highest charge is for the whole visit, so what a service taken off earlier cost counts towards it.
  const charge = ordered ? (by === "autodeck" ? 0 : orderEndChargePaise(b, i.nowMs, i.serviceId)) : removalChargePaise({ by, line: { category: line.category, paidPricePaise: pricePaise, minutes: line.durationMinutes }, order: null, scheduledAtMs: i.scheduledAtMs, nowMs: i.nowMs, rules, chargedPaise: removalFeesPaise(b.priceBreakdown) });
  const feePaise = Math.min(charge, Math.max(0, i.paidPaise));
  const next = priceWithoutService(b, i.serviceId, Math.round((feePaise * 100) / (100 + rate))), totalPaise = next.breakdown.total;
  return {
    serviceId: i.serviceId, name: line.name, pricePaise, free: charge === 0,
    freeUntilMs: small ? null : moveFreeUntil([{ category: line.category }], i.scheduledAtMs, rules),
    feePaise, refundPaise: Math.max(0, i.paidPaise - totalPaise), totalPaise, duePaise: Math.max(0, totalPaise - i.paidPaise),
    after: { ...next, payment: b.combinedPayment ? paymentAfterRemoval(b.combinedPayment, totalPaise, i.paidPaise > 0) : null },
  };
}

/** The bill without one service. When the main one goes, the next service becomes the main one. */
export function priceWithoutService(b: { serviceId: string; lines: readonly Line[]; priceBreakdown: PriceBreakdown }, serviceId: string, feePaise: number): { serviceId: string; lines: Line[]; breakdown: PriceBreakdown } {
  const gone = b.lines.find((l) => l.serviceId === serviceId), lines = b.lines.filter((l) => l.serviceId !== serviceId), next = lines[0];
  if (!gone || !next) throw Error("Keep at least one service.");
  const pb = b.priceBreakdown, others = pb.addOns.reduce((n, a) => n + a.price, 0);
  let out: PriceBreakdown;
  if (serviceId === b.serviceId) {
    const main = pb.subtotal - others - pb.pickupFee - pb.dropFee;
    if (main < 0 || !pb.addOns.some((a) => a.id === next.serviceId)) throw Error("Price needs review.");
    out = { ...pb, basePrice: next.price, scopeAdjustment: 0, addOns: pb.addOns.filter((a) => a.id !== next.serviceId), subtotal: pb.subtotal - main, membershipDiscount: null, membershipDiscountPercent: null };
  } else {
    const line = pb.addOns.find((a) => a.id === serviceId);
    if (!line) throw Error("Price needs review.");
    out = { ...pb, addOns: pb.addOns.filter((a) => a.id !== serviceId), subtotal: pb.subtotal - line.price };
  }
  if (feePaise > 0) out = { ...out, addOns: [...out.addOns, { id: `${REMOVAL_FEE_PREFIX}${serviceId}`, name: `Cancellation charge, ${gone.name}`, price: feePaise }], subtotal: out.subtotal + feePaise };
  const taxable = out.subtotal - (out.membershipDiscount ?? 0), tax = Math.round((taxable * out.taxRatePercent) / 100), exact = taxable + tax;
  if (taxable < 0) throw Error("Price needs review.");
  out = { ...out, tax, total: exact };
  if (pb.roundOffPaise !== undefined) out = roundedCombinedBreakdown({ ...out, roundOffPaise: 0 });
  return { serviceId: serviceId === b.serviceId ? next.serviceId : b.serviceId, lines, breakdown: out };
}

/** The payment plan for the smaller bill. An advance already paid stays paid and counts towards what is left; one not paid yet is worked out again. */
export function paymentAfterRemoval(was: CombinedPaymentSnapshot, totalPaise: number, paid: boolean): CombinedPaymentSnapshot {
  if (was.choice === "full" || (!paid && was.heldAdvancePaise === undefined)) return was.version === 3 ? roundedCombinedCheckoutAmounts(totalPaise, was.choice) : combinedCheckoutAmounts(totalPaise, was.choice);
  const held = was.heldAdvancePaise ?? was.payNowPaise, payNow = Math.min(held, totalPaise);
  return { version: was.version, choice: "advance20", totalPaise, payNowPaise: payNow, balancePaise: totalPaise - payNow, heldAdvancePaise: held };
}

/** Paise of one payment that already belong to a removed service: on the way back or given back. */
export function removedFromPayment(b: { serviceRemovals?: readonly ServiceRemoval[] }, paymentId: string): { owedPaise: number; returnedPaise: number; requestIds: string[] } {
  const mine = (b.serviceRemovals ?? []).flatMap((r) => r.entries).filter((e) => e.paymentId === paymentId);
  return { owedPaise: mine.reduce((n, e) => n + e.returnPaise, 0), returnedPaise: mine.reduce((n, e) => n + e.returnedPaise, 0), requestIds: mine.flatMap((e) => (e.requestId ? [e.requestId] : [])) };
}

/** Splits money that goes back over the online payments, the latest one first, so the advance is touched last. */
export function splitRemovalRefund(paid: readonly { paymentId: string; keptPaise: number; advance: boolean }[], refundPaise: number): ServiceRemoval["entries"] {
  let left = refundPaise;
  const out: ServiceRemoval["entries"] = [];
  for (const p of [...paid].sort((a, b) => Number(a.advance) - Number(b.advance) || a.paymentId.localeCompare(b.paymentId))) {
    const back = Math.min(left, p.keptPaise);
    if (back > 0) out.push({ paymentId: p.paymentId, returnPaise: back, returnedPaise: 0, requestId: null });
    left -= back;
  }
  if (left !== 0) throw Error("Payments do not cover this refund.");
  return out;
}
