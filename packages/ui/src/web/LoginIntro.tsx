// Brief white splash with the AD monogram, shown once per browser session before a sign-in screen (Customer, Studio
// and Admin). Consistency audit, 15 Dec 2026: never black, monogram only, gone within 600ms so the real login paints
// fast on slow phones. Web only: plain DOM elements, so it renders the same under react-native-web and Next. It skips
// itself for people who ask for reduced motion and can be tapped away.
import { createElement, useEffect, useState } from "react";
import { LOGO_MARK_SVG } from "../theme/logo.js";
import { wordmarkIntroSvg } from "../theme/wordmark-intro.js";

const SEEN = "autodeck-login-intro";
// SMIL timing counts from page load, so an SVG added later would already be "finished". Restart its clock on mount.
const restart = (el: unknown) => { (el as { querySelector?: (q: string) => { setCurrentTime?: (t: number) => void } | null } | null)?.querySelector?.("svg")?.setCurrentTime?.(0); };
// This package builds without the DOM library; describe the few browser calls used here.
type Browser = { matchMedia?: (q: string) => { matches: boolean }; sessionStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void }; setTimeout(f: () => void, ms: number): number; clearTimeout(id: number): void };
const browser = (): Browser | null => ((globalThis as { window?: Browser }).window ?? null);
/** Splash timings: hold, then fade. Together they stay at or under the 600ms budget. */
export const SPLASH_HOLD_MS = 350;
export const SPLASH_FADE_MS = 200;
const MARK_SVG = LOGO_MARK_SVG.replace(/width="\d+" height="\d+"/, 'width="100%" height="100%"');

function shouldPlay(): boolean {
  const window = browser();
  if (!window) return false;
  try { if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false; } catch { /* play */ }
  try { if (window.sessionStorage.getItem(SEEN)) return false; window.sessionStorage.setItem(SEEN, "1"); } catch { /* play */ }
  return true;
}

export function LoginIntro({ onDone }: { onDone?: () => void }) {
  const [phase, setPhase] = useState<"off" | "show" | "fade">("off");
  useEffect(() => {
    const window = browser();
    if (!window || !shouldPlay()) { onDone?.(); return; }
    setPhase("show");
    const a = window.setTimeout(() => { setPhase("fade"); onDone?.(); }, SPLASH_HOLD_MS);
    const b = window.setTimeout(() => setPhase("off"), SPLASH_HOLD_MS + SPLASH_FADE_MS);
    return () => { window.clearTimeout(a); window.clearTimeout(b); };
  }, []);
  if (phase === "off") return null;
  return createElement(
    "div",
    {
      role: "presentation",
      onClick: () => setPhase("fade"),
      style: {
        position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
        background: "#FFFFFF",
        opacity: phase === "fade" ? 0 : 1, transition: `opacity ${SPLASH_FADE_MS}ms ease`,
      },
    },
    createElement("div", { "data-splash": "monogram", style: { width: 96, height: Math.round((96 * 640) / 1124), lineHeight: 0 }, dangerouslySetInnerHTML: { __html: MARK_SVG } }),
  );
}

/** The same reveal, inline, for the logo above the sign-in card (plays on every visit, static for reduced motion). */
export function AnimatedWordmark({ height, onDark, id = "adlogo" }: { height: number; onDark: boolean; id?: string }) {
  const [reduce, setReduce] = useState(false);
  useEffect(() => { try { setReduce(browser()?.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true); } catch { /* animate */ } }, []);
  const svg = wordmarkIntroSvg(id, onDark);
  return createElement("div", { ref: restart, style: { width: Math.round((height * 2984) / 640), height }, dangerouslySetInnerHTML: { __html: reduce ? svg.replace(/<animate[^>]*\/>|<animateTransform[^>]*\/>/g, "").replace(/opacity="0"/g, 'opacity="1"').replace(/width="0"/, 'width="1960"') : svg } });
}
