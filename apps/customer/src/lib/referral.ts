// Referral: one place for the reward wording, the personal code and the share message every "Bring a friend" button uses.
/** The reward, as one value. Change it here and everywhere follows. */
export const REFERRAL_REWARD_TEXT = "Your friend's first wash is free";

/**
 * On (owner, 10 Dec 2026). The server checks the code and makes the friend's first wash free (createBooking +
 * getMyReferralCode). Needs those functions live before this reaches main. While false the share message promises
 * nothing, no code is shown and no code field appears.
 */
export const REFERRAL_LIVE = true;

const BASE = "AutoDeck, car care studio in Ahmedabad. Book on https://app.autodeck.in";

import { referralCodeFor, normaliseReferralCode } from "@autodeck/core";
export { referralCodeFor, normaliseReferralCode };

/** The code to send with a booking: valid, and never the customer's own. */
export function referralCodeToSend(input: string, ownUid: string, live: boolean = REFERRAL_LIVE): string | null {
  if (!live) return null;
  const c = normaliseReferralCode(input);
  return c && c !== referralCodeFor(ownUid) ? c : null;
}

export function referralShareMessage(code?: string | null, live: boolean = REFERRAL_LIVE): string {
  return live && code ? `${BASE}\n${REFERRAL_REWARD_TEXT}. Use my code ${code} when you book.` : BASE;
}

export function referralSubtitle(code?: string | null, live: boolean = REFERRAL_LIVE): string {
  return live ? (code ? `Your code ${code}` : REFERRAL_REWARD_TEXT) : "Share AutoDeck";
}
