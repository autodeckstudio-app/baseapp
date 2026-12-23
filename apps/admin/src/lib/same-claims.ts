import type { AutoDeckClaims } from "@autodeck/auth";

/** True when two claim sets carry the same values (key order ignored). */
export function sameClaims(a: AutoDeckClaims | null, b: AutoDeckClaims | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : 1))) : x));
  return canon(a) === canon(b);
}
