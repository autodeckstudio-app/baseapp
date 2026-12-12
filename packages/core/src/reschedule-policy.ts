// Customer reschedule rules (basket item 6, adopted 2 Nov).
//
// Adopted rule: WASH services (category "washing") - one free move, up to
// 4 hours before the start; inside that window, contact the studio.
//
// The wash confirmation was wash-specific. Every other category - including
// non-wash services that happen to share the cancellation policy's "short"
// band - keeps the legacy cutoff (24h). Owner, 12 Dec 2026: every booking can
// be moved once, so the legacy count is now 1 (MAX_CUSTOMER_RESCHEDULES).
// Unknown/missing categories also keep the legacy rule.
//
// Premium (pay-at-studio) services: the adopted second half of item 6 is a
// reschedule REQUEST at least 24 hours ahead with Admin approval. That flow
// is a preview capability pending migration/backward-compat review and
// activation; until it lands, premium keeps this legacy self-serve rule.
// The legacy path here is transitional, NOT the adopted final policy.
import { MAX_CUSTOMER_RESCHEDULES, CANCELLATION_FREE_WINDOW_HOURS } from "./constants.js";

export const RESCHEDULE_WASH_MAX_COUNT = 1;
export const RESCHEDULE_WASH_CUTOFF_HOURS = 4;
export const RESCHEDULE_LEGACY_MAX_COUNT = MAX_CUSTOMER_RESCHEDULES;
export const RESCHEDULE_LEGACY_CUTOFF_HOURS = CANCELLATION_FREE_WINDOW_HOURS;

/** Premium reschedule REQUEST cutoff (basket item 6): a request must be made at
 *  least this many hours before the CURRENT appointment start. INTERPRETATION,
 *  not final policy - flagged for owner review; shared by the server guard and
 *  the customer UI so they cannot drift. */
export const PREMIUM_REQUEST_CUTOFF_HOURS = 24;

export type RescheduleRule = { maxCount: number; cutoffHours: number };

// Only the confirmed wash category gets the new rule (menu group "wash" = ["washing"]).
const WASH_CATEGORY = "washing";

export function rescheduleRule(category: string | null | undefined): RescheduleRule {
  if (category === WASH_CATEGORY) {
    return { maxCount: RESCHEDULE_WASH_MAX_COUNT, cutoffHours: RESCHEDULE_WASH_CUTOFF_HOURS };
  }
  return { maxCount: RESCHEDULE_LEGACY_MAX_COUNT, cutoffHours: RESCHEDULE_LEGACY_CUTOFF_HOURS };
}
