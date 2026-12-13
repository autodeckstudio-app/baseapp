// Which bookings must be paid in full online (owner decision, 13 Dec 2026):
// washes, detailing and garage work are paid in full. Inspection and
// quote-on-request bookings, and every other service (protection, coatings,
// modifications), may reserve with the 20% advance.

export const FULL_PAYMENT_HOMES = ["washing", "detailing", "garage"] as const;

export type PaymentPolicyService = {
  category?: string | null;
  priceOnRequest?: boolean | null;
  customerMenu?: { home?: string | null; priceMode?: string | null } | null;
};

function home(s: PaymentPolicyService): string {
  return s.customerMenu?.home ?? s.category ?? "";
}

function isQuoteOrInspection(s: PaymentPolicyService): boolean {
  const mode = s.customerMenu?.priceMode;
  return s.priceOnRequest === true || mode === "quote" || mode === "inspection" || s.category === "inspection";
}

/** True when the visit may be reserved with the 20% advance. */
export function advanceAllowed(services: readonly PaymentPolicyService[], opts: { quoteBooking: boolean }): boolean {
  if (opts.quoteBooking) return true;
  if (services.some(isQuoteOrInspection)) return true;
  // Pickup and drop is an add-on: it never decides how the visit is paid.
  const work = services.filter((s) => s.category !== "pickup");
  return work.some((s) => !(FULL_PAYMENT_HOMES as readonly string[]).includes(home(s)));
}
