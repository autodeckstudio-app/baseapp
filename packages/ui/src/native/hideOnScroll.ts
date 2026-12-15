// Tab bar hides while the page scrolls down and returns on scroll up (consistency audit, 15 Dec 2026), the same rule
// the customer app already follows. Web only: one capturing scroll listener sees every scroll container, so screens
// need no wiring. Native returns false (bar always shown).
import { useEffect, useState } from "react";
import { Platform } from "react-native";

type El = { scrollTop?: number; scrollY?: number };
type Doc = { addEventListener(t: string, f: (e: { target: unknown }) => void, o: object): void; removeEventListener(t: string, f: (e: { target: unknown }) => void, o: object): void; scrollingElement?: El };

/** Pure step: given the last offset and the new one, is the bar hidden? Small moves (under 6px) keep the state. */
export function nextHidden(hidden: boolean, lastY: number, y: number): boolean {
  if (y < 24) return false;
  if (y - lastY > 6) return true;
  if (lastY - y > 6) return false;
  return hidden;
}

export function useHideOnScroll(enabled = true): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const doc = (globalThis as { document?: Doc }).document;
    if (!enabled || Platform.OS !== "web" || !doc) return undefined;
    // Reduced motion keeps the bar in place rather than sliding it.
    try { if ((globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined; } catch { /* slide */ }
    const last = new WeakMap<object, number>();
    let state = false;
    const onScroll = (e: { target: unknown }) => {
      const t = (e.target && typeof e.target === "object" && "scrollTop" in (e.target as object) ? e.target : doc.scrollingElement) as El & object | undefined;
      if (!t) return;
      const y = t.scrollTop ?? 0;
      const next = nextHidden(state, last.get(t) ?? 0, y);
      last.set(t, y);
      if (next !== state) { state = next; setHidden(next); }
    };
    const opts = { capture: true, passive: true };
    doc.addEventListener("scroll", onScroll, opts);
    return () => doc.removeEventListener("scroll", onScroll, opts);
  }, [enabled]);
  return hidden;
}
