// A booking row must name what was booked. The live catalogue only lists services on the menu today, so a booking made
// for a service that was later taken off the menu would have no name. Ask the server for those names, once each
// (launch plan Phase 2: customers no longer read the services collection directly).
import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

const cache = new Map<string, string | null>();

/** Ids that no known name covers yet. */
export function missingNameIds(ids: string[], known: Record<string, string>): string[] {
  return [...new Set(ids)].filter((id) => id && !known[id] && !cache.has(id));
}

export function cachedName(id: string): string | null {
  return cache.get(id) ?? null;
}

export async function loadServiceNames(ids: string[], call = httpsCallable<{ ids: string[] }, { names: Record<string, string> }>(functions, "getServiceNames")): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const ask = [...new Set(ids)].filter((id) => id && !cache.has(id));
  for (let i = 0; i < ask.length; i += 50) {
    const batch = ask.slice(i, i + 50);
    try {
      const { names } = (await call({ ids: batch })).data;
      for (const id of batch) cache.set(id, names[id]?.trim() || null);
    } catch { /* leave uncached: the next screen visit asks again */ }
  }
  for (const id of new Set(ids)) { const n = cache.get(id); if (n) out[id] = n; }
  return out;
}
