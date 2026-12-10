/**
 * Gift links: https://app.autodeck.in/gifts?code=GW-XXXX-XXXX
 *
 * On web the code is read from the address bar as soon as the app loads, kept
 * in sessionStorage (this tab only, gone when it closes, dropped after TTL_MS),
 * and removed from the address bar so it does not stay in history, in a
 * bookmark or in the Referer of anything the page loads afterwards. Sign-in,
 * new-customer setup and page refresh then find it here, and Friends & gifts
 * fills it into the "Use this code" box. Nothing is claimed until the customer
 * taps Use this code.
 *
 * Without a browser (no native build ships yet) rememberGiftLinkCode keeps a
 * code in memory for this app session.
 */
import { normaliseGiftCode } from "@autodeck/core";

export const GIFT_REDEEM_PATH = "/gifts";
const KEY = "autodeck.giftLink.v1";
const TTL_MS = 2 * 60 * 60 * 1000;

type Loc = { pathname: string; search: string; hash: string };
type Win = { location?: Loc; sessionStorage?: Storage; history?: { replaceState: (data: unknown, unused: string, url: string) => void; state?: unknown } };

let memory: { code: string; at: number } | null = null;

function win(): Win | null {
  return (globalThis as { window?: Win }).window ?? null;
}
function store(): Storage | null {
  try { return win()?.sessionStorage ?? null; } catch { return null; }
}

export const isGiftRedeemPath = (pathname: string): boolean => /^\/gifts\/?$/.test(pathname);

/** Keep a code for the Friends & gifts code box. Invalid input is ignored. */
export function rememberGiftLinkCode(input: string | null | undefined, now: number = Date.now()): string | null {
  const code = input ? normaliseGiftCode(input) : null;
  if (!code) return null;
  memory = { code, at: now };
  try { store()?.setItem(KEY, JSON.stringify(memory)); } catch { /* storage blocked: memory still has it */ }
  return code;
}

/** The waiting code, if one arrived in the last TTL_MS. Does not clear it. */
export function peekGiftLinkCode(now: number = Date.now()): string | null {
  // The tab's storage decides when there is one (it is what survives a refresh); memory is only for no-browser builds.
  let saved: unknown = memory;
  const s = store();
  if (s) { try { const raw = s.getItem(KEY); saved = raw ? JSON.parse(raw) : null; } catch { saved = memory; } }
  if (!saved || typeof saved !== "object") return null;
  const { code, at } = saved as { code?: unknown; at?: unknown };
  if (typeof code !== "string" || typeof at !== "number" || at > now + 60_000 || now - at > TTL_MS) return null;
  return normaliseGiftCode(code);
}

/** Forget the waiting code (after it is claimed, or when the visitor dismisses it). */
export function clearGiftLinkCode(): void {
  memory = null;
  try { store()?.removeItem(KEY); } catch { /* ignore */ }
}

/**
 * Web only: if the page was opened from a gift link, keep the code and take it
 * out of the address bar. Safe to call more than once. Returns the code kept.
 */
export function captureGiftLinkFromLocation(now: number = Date.now()): string | null {
  const w = win();
  const loc = w?.location;
  if (!loc || !isGiftRedeemPath(loc.pathname)) return null;
  const params = new URLSearchParams(loc.search);
  const raw = params.get("code");
  if (raw === null) return null;
  const code = rememberGiftLinkCode(raw, now);
  params.delete("code");
  const rest = params.toString();
  try { w?.history?.replaceState(w.history.state ?? null, "", `${GIFT_REDEEM_PATH}${rest ? `?${rest}` : ""}${loc.hash}`); } catch { /* address bar only */ }
  return code;
}

/** Where to go after sign-in or setup when nothing else was asked for. */
export const homeOrGiftRedeem = (fallback: string): string => (peekGiftLinkCode() ? GIFT_REDEEM_PATH : fallback);

// Runs when the root layout imports this module: before the router reads the URL and before the sign-in guard
// remembers the page, so neither ever sees the code.
captureGiftLinkFromLocation();
