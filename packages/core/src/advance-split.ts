// Pay-at-studio advance split (basket item 4, PREVIEW - not activated).
// Adopted: the pay-at-studio choice takes a 20% advance online and 80% at the
// studio; the full-online path is untouched.
//
// Two policy inputs are OWNER-ADOPTED (2 Nov 2026, "All 3",
// phonemsg-01M6E9RW910BVRC0PJTQ3AG0M5):
//  - basis: "service_total_only" - the advance is 20% of the discounted
//    service price including GST, EXCLUDING pickup/drop.
//  - rounding: "ceil" - the advance rounds UP to the next whole rupee; the
//    balance is the exact remainder.
// Parameters stay REQUIRED with no defaults as defense-in-depth (no call site
// can silently assume a policy), but these are the adopted values.

export const ADVANCE_PERCENT = 20;

export type AdvanceBasis = "service_total_only" | "service_total_plus_pickup";
export type AdvanceRounding = "round" | "floor" | "ceil";

export type AdvanceSplit = {
  advancePaise: number;
  dueAtStudioPaise: number;
  basis: AdvanceBasis;
  rounding: AdvanceRounding;
};

export function advanceSplit(
  serviceTotalPaise: number,
  pickupTotalPaise: number,
  basis: AdvanceBasis,
  rounding: AdvanceRounding,
): AdvanceSplit {
  if (!Number.isInteger(serviceTotalPaise) || serviceTotalPaise < 0) throw new Error("serviceTotalPaise must be a non-negative integer (paise)");
  if (!Number.isInteger(pickupTotalPaise) || pickupTotalPaise < 0) throw new Error("pickupTotalPaise must be a non-negative integer (paise)");
  const basePaise = basis === "service_total_plus_pickup" ? serviceTotalPaise + pickupTotalPaise : serviceTotalPaise;
  const raw = (basePaise * ADVANCE_PERCENT) / 100;
  // ceil is the OWNER-ADOPTED mode (2 Nov 2026): round the advance UP TO THE
  // NEXT WHOLE RUPEE, not the next paisa. 20% of Rs 1,768.82 = Rs 353.764 ->
  // Rs 354.00 (35400 paise). round/floor stay paisa-level caller decisions;
  // they are not the adopted policy.
  const advancePaise = rounding === "floor" ? Math.floor(raw) : rounding === "ceil" ? Math.ceil(raw / 100) * 100 : Math.round(raw);
  // The studio balance is always the true remainder, never its own rounding of
  // 80% - so advance + balance always equals the full charge exactly.
  return { advancePaise, dueAtStudioPaise: basePaise - advancePaise, basis, rounding };
}

// What a customer is told BEFORE paying about a visit they do not come to (owner, 25 Dec 2026: the paid booking
// waits for a new time and nothing is refunded by itself; kept-visits.ts). A booking made after reading this
// carries noShowRule "all"; earlier bookings keep the 20% promise (refund-policy.ts, rule A).
export const NO_SHOW_ADVANCE_DISCLOSURE =
  "If you don't come that day, your booking waits for a new time. The advance you paid stays with it and is not refunded.";
export const NO_SHOW_FULL_ONLINE_DISCLOSURE =
  "If you don't come that day, your booking waits for a new time. What you paid stays with it and is not refunded.";
