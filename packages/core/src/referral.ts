// Bring a friend (owner, 26 Dec 2026): when a friend who is new to AutoDeck joins the Club and has the first wash, the
// person who sent them gets a Regular Wash. Codes are shared by the app and the server so both work out the same one.
import type { ServiceJob } from "./types/job.js";
import { membershipDay } from "./membership-calendar.js";

/** The most washes one person can earn this way in a year. */
export const FRIEND_WASHES_A_YEAR = 5;

// No 0, 1, I or O so a code read aloud or typed from a message is hard to get wrong.
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const REFERRAL_CODE_RE = /^AD[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/;

/** A stable personal code for one customer: "AD" plus five characters derived from their id. The server stores and checks it. */
export function referralCodeFor(uid: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < uid.length; i++) {
    const c = uid.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
    h2 ^= h2 >>> 13;
  }
  let n = (h1 ^ Math.imul(h2, 0x9e3779b1)) >>> 0;
  let out = "";
  for (let i = 0; i < 5; i++) { out += ALPHABET[n & 31]; n = (n >>> 5) | ((n & 31) << 27); n = Math.imul(n, 0x2545f491) >>> 0 || n; }
  return `AD${out}`;
}

/** Tidy what a customer typed: upper case, no spaces or dashes. Returns null when it cannot be a code. */
export function normaliseReferralCode(input: string): string | null {
  const c = input.toUpperCase().replace(/[\s-]/g, "");
  return REFERRAL_CODE_RE.test(c) ? c : null;
}

/** New to AutoDeck: no finished visit before today. Today's own first wash does not count against them. */
export const isNewFriend = (visits: readonly Pick<ServiceJob, "status" | "sealedAt" | "createdAt">[], now: Date | number | string = new Date()): boolean =>
  !visits.some((v) => v.status === "DELIVERED" && membershipDay(v.sealedAt ?? v.createdAt) < membershipDay(now));

/** Kept on the friend's plan until the first wash is done. `result` says what happened, for the office. */
export interface ClubInvite { code: string; customerId: string; result?: "given" | "not_new" | "limit" }
/** referralCodes/{code}: which customer owns a code. Server only. */
export interface ReferralCodeRecord { code: string; tenantId: string; customerId: string; uid: string; createdAt: string }
