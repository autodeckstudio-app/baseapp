import type { Booking, PriceBreakdown } from "./types/booking.js";
import { combinedCheckoutAmounts, REMOVAL_FEE_PREFIX, roundedCombinedBreakdown, roundedCombinedCheckoutAmounts, type CombinedPaymentSnapshot } from "./combined-checkout.js";
import { CANCEL_BIGGER, isBiggerService } from "./cancellation-policy.js";

/** One service taken off a booking that goes on with the rest. */
export interface ServiceRemoval {
  id: string;
  serviceId: string;
  name: string;
  /** paise: what this service cost on the bill */
  pricePaise: number;
  /** paise: the late fee that stays on the bill */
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

/**
 * The fee for taking one service off while the rest goes on. Small services come off free. A big one (ceramic, film,
 * garage) held a bay for hours, so inside the last 24 hours the usual share of its own price stays. The studio pays no fee.
 */
export function removalFeePaise(i: { category: string | null | undefined; pricePaise: number; scheduledAtMs: number; nowMs: number; by: "customer" | "admin" }): number {
  if (i.by === "admin" || !isBiggerService(i.category)) return 0;
  if ((i.scheduledAtMs - i.nowMs) / 3_600_000 >= CANCEL_BIGGER.freeUntilHours) return 0;
  return Math.round((Math.max(0, i.pricePaise) * CANCEL_BIGGER.feePercent) / 100);
}

type Line = NonNullable<Booking["lines"]>[number];

/** What the customer really pays for one line: the main one after its Club discount or free wash. */
export function linePaidPaise(pb: PriceBreakdown, mainId: string, serviceId: string): number {
  const extra = pb.addOns.find((a) => a.id === serviceId);
  if (serviceId !== mainId) return extra?.price ?? 0;
  const others = pb.addOns.reduce((n, a) => n + a.price, 0);
  return Math.max(0, pb.subtotal - others - pb.pickupFee - pb.dropFee - (pb.membershipDiscount ?? 0));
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
  if (feePaise > 0) out = { ...out, addOns: [...out.addOns, { id: `${REMOVAL_FEE_PREFIX}${serviceId}`, name: `Late change, ${gone.name}`, price: feePaise }], subtotal: out.subtotal + feePaise };
  const taxable = out.subtotal - (out.membershipDiscount ?? 0), tax = Math.round((taxable * out.taxRatePercent) / 100), exact = taxable + tax;
  if (taxable < 0) throw Error("Price needs review.");
  out = { ...out, tax, total: exact };
  if (pb.roundOffPaise !== undefined) out = roundedCombinedBreakdown({ ...out, roundOffPaise: 0 });
  return { serviceId: serviceId === b.serviceId ? next.serviceId : b.serviceId, lines, breakdown: out };
}

/** The payment plan for the smaller bill. An advance already paid stays paid and counts towards what is left. */
export function paymentAfterRemoval(was: CombinedPaymentSnapshot, totalPaise: number): CombinedPaymentSnapshot {
  if (was.choice === "full") return was.version === 3 ? roundedCombinedCheckoutAmounts(totalPaise, "full") : combinedCheckoutAmounts(totalPaise, "full");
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
