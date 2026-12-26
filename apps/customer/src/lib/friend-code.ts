// Bring a friend to the Club. The link https://app.autodeck.in/membership?friend=AD2K7QX carries the sharer's own code. It is
// kept on this phone until the friend joins, because most people open the link days before they come in.
import { useEffect } from "react";
import { httpsCallable } from "firebase/functions";
import { normaliseReferralCode, referralCodeFor } from "@autodeck/core";
import { functions } from "./firebase";

const KEY = "autodeck.friend.v1";
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

type Win = { location?: { pathname: string; search: string; hash: string }; localStorage?: Storage; history?: { replaceState: (data: unknown, unused: string, url: string) => void; state?: unknown } };
let memory: { code: string; at: number } | null = null;

const win = (): Win | null => (globalThis as { window?: Win }).window ?? null;
const store = (): Storage | null => { try { return win()?.localStorage ?? null; } catch { return null; } };

export function rememberFriendCode(input: string | null | undefined, now: number = Date.now()): string | null {
  const code = input ? normaliseReferralCode(input) : null;
  if (!code) return null;
  memory = { code, at: now };
  try { store()?.setItem(KEY, JSON.stringify(memory)); } catch { /* storage blocked: memory still has it */ }
  return code;
}

/** The friend's code waiting on this phone. Never the person's own. */
export function friendCodeFor(ownUid: string, now: number = Date.now()): string | null {
  let saved: unknown = memory;
  try { const raw = store()?.getItem(KEY); if (raw) saved = JSON.parse(raw); } catch { /* memory decides */ }
  const { code, at } = (saved ?? {}) as { code?: unknown; at?: unknown };
  if (typeof code !== "string" || typeof at !== "number" || now - at > KEEP_MS) return null;
  const good = normaliseReferralCode(code);
  return good && good !== referralCodeFor(ownUid) ? good : null;
}

export function forgetFriendCode(): void {
  memory = null;
  try { store()?.removeItem(KEY); } catch { /* ignore */ }
}

/** Web only: keep the code from the link and take it out of the address bar. */
export function captureFriendCode(now: number = Date.now()): string | null {
  const w = win(), loc = w?.location;
  if (!loc || !/^\/membership\/?$/.test(loc.pathname)) return null;
  const params = new URLSearchParams(loc.search), raw = params.get("friend");
  if (raw === null) return null;
  const code = rememberFriendCode(raw, now);
  params.delete("friend");
  const rest = params.toString();
  try { w?.history?.replaceState(w.history.state ?? null, "", `/membership${rest ? `?${rest}` : ""}${loc.hash}`); } catch { /* address bar only */ }
  return code;
}

export const friendShareMessage = (code: string): string =>
  `I look after my car at AutoDeck in Ahmedabad. Join the AutoDeck Club with my link:\nhttps://app.autodeck.in/membership?friend=${code}`;

const done = new Set<string>();
/** The code is worked out on the phone; this tells the server whose it is, once. */
export function useRegisterFriendCode(uid: string | null): void {
  useEffect(() => {
    if (!uid || done.has(uid)) return;
    done.add(uid);
    httpsCallable<Record<string, never>, { code: string }>(functions, "getMyReferralCode")({}).catch(() => { done.delete(uid); });
  }, [uid]);
}

// Runs when the root layout imports this module, before the router reads the address.
captureFriendCode();
