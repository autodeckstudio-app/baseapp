/** What the customer may see of their own estimate.
 *
 * Owner's rule (10 Dec 2026): the customer only ever sees estimates that are
 * live. An expired offer leaves the list completely: no card, no expired badge,
 * no banner. A draft being priced is live and says so. Decided, closed and
 * expired records stay on the staff side, where the office re-offers or closes
 * them and can see every amount already sent.
 *
 * The server keeps the state machine (packages/core/src/visit-intake.ts); this
 * module only decides what the customer's screen shows. */
export type EstimateState = 'pricing' | 'needs_you';

export type EstimateView = {
  state: EstimateState;
  chip: string;
  tone: 'accent' | 'neutral';
  /** valid_until renders the window end; pricing has no date. */
  timingKind: 'valid_until' | 'pricing';
  timingAt: string | null;
  /** What happens next, in the customer's words. Never staff wording. */
  note: string;
  /** Approve all services / Decline. Only an open offer inside its window. */
  answer: boolean;
};

/** Null means: not the customer's business. Expired, decided and closed
 * estimates are filtered out of every customer surface by this one function. */
export function estimateView(i: { status: string; expiresAt: string | null }, now: number): EstimateView | null {
  if (i.status === 'draft')
    return { state: 'pricing', chip: 'Pricing', tone: 'neutral', timingKind: 'pricing', timingAt: null, note: 'We will message you when your price is ready.', answer: false };
  if (i.status !== 'offered') return null;
  // An offer without a usable expiry fails closed: it is not answerable, so it is not shown.
  if (!i.expiresAt || !Number.isFinite(Date.parse(i.expiresAt)) || Date.parse(i.expiresAt) <= now) return null;
  return { state: 'needs_you', chip: 'Needs you', tone: 'accent', timingKind: 'valid_until', timingAt: i.expiresAt, note: 'No payment now · extras later need your OK', answer: true };
}

/** One line for the section heading: one live estimate, or several. */
export function estimateSectionTitle(count: number): string {
  return count > 1 ? 'Your estimates' : 'Your estimate';
}
