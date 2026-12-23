// Which Studio screens show Back, and where Back falls back to when there is no history (a hard load).
// Back itself always returns to the page the user came from; the fallback is only for a cold load.
//
// The rule: every screen shows Back except the five tab roots, which the bottom bar already reaches.
// Screens under jobs/ and lookup/ get Back from their own stack header, so the title draws none there.
export const STUDIO_TAB_ROOTS: ReadonlySet<string> = new Set(["", "index", "bays", "walkin", "lookup", "account"]);
const STACKS: ReadonlySet<string> = new Set(["jobs", "lookup"]);
const PARENTS: Record<string, string> = {
  calendar: "/(tabs)/account", estimates: "/(tabs)/account", "store-orders": "/(tabs)/account",
  "gift-check": "/(tabs)/lookup", "check-in": "/(tabs)/expected", memberships: "/(tabs)/lookup",
};

export function studioBackFallback(segs: string[]): string | null {
  if (segs[0] !== "(tabs)") return null;
  const root = segs[1] ?? "";
  if (STUDIO_TAB_ROOTS.has(root) || STACKS.has(root)) return null;
  return PARENTS[root] ?? "/(tabs)";
}
