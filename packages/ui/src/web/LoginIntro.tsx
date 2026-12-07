// Full-screen logo reveal shown once per browser session before a sign-in screen (Customer, Studio and Admin).
// Web only: plain DOM elements, so it renders the same under react-native-web and Next. It skips itself for people
// who ask for reduced motion, can be tapped away, and never blocks the sign-in buttons for more than ~2.4 seconds.
import { createElement, useEffect, useState } from "react";
import { WORDMARK_INTRO_SECONDS, wordmarkIntroSvg } from "../theme/wordmark-intro.js";

const SEEN = "autodeck-login-intro";
// SMIL timing counts from page load, so an SVG added later would already be "finished". Restart its clock on mount.
const restart = (el: unknown) => { (el as { querySelector?: (q: string) => { setCurrentTime?: (t: number) => void } | null } | null)?.querySelector?.("svg")?.setCurrentTime?.(0); };
// This package builds without the DOM library; describe the few browser calls used here.
type Browser = { matchMedia?: (q: string) => { matches: boolean }; sessionStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void }; setTimeout(f: () => void, ms: number): number; clearTimeout(id: number): void };
const browser = (): Browser | null => ((globalThis as { window?: Browser }).window ?? null);
const HOLD_MS = WORDMARK_INTRO_SECONDS * 1000 + 250;
const FADE_MS = 450;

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
    const a = window.setTimeout(() => { setPhase("fade"); onDone?.(); }, HOLD_MS);
    const b = window.setTimeout(() => setPhase("off"), HOLD_MS + FADE_MS);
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
        background: "radial-gradient(60% 45% at 50% 55%, rgba(236,134,56,0.10) 0%, rgba(11,11,12,0) 70%), #0B0B0C",
        opacity: phase === "fade" ? 0 : 1, transition: `opacity ${FADE_MS}ms ease`,
      },
    },
    createElement("div", { ref: restart, style: { width: "min(78vw, 520px)", opacity: phase === "fade" ? 0 : 1, transition: "opacity 200ms ease" }, dangerouslySetInnerHTML: { __html: wordmarkIntroSvg("adintro") } }),
  );
}

/** The same reveal, inline, for the logo above the sign-in card (plays on every visit, static for reduced motion). */
export function AnimatedWordmark({ height, onDark, id = "adlogo" }: { height: number; onDark: boolean; id?: string }) {
  const [reduce, setReduce] = useState(false);
  useEffect(() => { try { setReduce(browser()?.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true); } catch { /* animate */ } }, []);
  const svg = wordmarkIntroSvg(id, onDark);
  return createElement("div", { ref: restart, style: { width: Math.round((height * 2984) / 640), height }, dangerouslySetInnerHTML: { __html: reduce ? svg.replace(/<animate[^>]*\/>|<animateTransform[^>]*\/>/g, "").replace(/opacity="0"/g, 'opacity="1"').replace(/width="0"/, 'width="1960"') : svg } });
}
