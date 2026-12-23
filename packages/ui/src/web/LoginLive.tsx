// The sign-in page for Customer and Studio on the web: a silver "live wallpaper" (slow light, one wave, a light sweep),
// a rotating AutoDeck badge, a two-line headline, the car driving in on clean white, and a glass slide-to-sign-in button.
// Plain DOM elements (createElement), so it renders the same under react-native-web and Next.
// The slide button also works with a plain tap and with Enter or Space, so nobody is stuck if they do not slide.
import { createElement as h, type ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { AnimatedWordmark, LoginIntro } from "./LoginIntro.js";
import { LoginCar } from "./LoginCar.js";
import { LOGO_MARK_SVG } from "../theme/logo.js";

const INK = "#111113";
const SOFT = "rgba(17,17,19,.62)";
const ORANGE = "#E5640F";
const SIDE = 22;
const KNOB = 52;
const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";
const SILVER = "linear-gradient(170deg,#BFC4CA 0%,#E3E5E8 48%,#C3C8CE 100%)";
const SEAL = "AUTODECK · CAR CARE STUDIO · AHMEDABAD · ";
const G = '<svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

const DISPLAY = "'AD Display', Inter, 'Helvetica Neue', Arial, sans-serif";
// Inter Tight 800 (SIL Open Font License), self-hosted in each app's public/fonts: about 22 KB, no outside request.
const CSS = "@font-face{font-family:'AD Display';src:url(/fonts/inter-tight-latin-800-normal.woff2) format('woff2');font-weight:800;font-style:normal;font-display:swap}"
  + ".al-root{height:100dvh}"
  + ".al-sky,.al-low{position:absolute;left:0;right:0;overflow:hidden;pointer-events:none;background:" + SILVER + "}"
  + ".al-sky{top:0;bottom:-90px;-webkit-mask-image:linear-gradient(180deg,#000 62%,transparent 100%);mask-image:linear-gradient(180deg,#000 62%,transparent 100%)}"
  + ".al-low{bottom:0;top:-70px;background:#D3D7DB;-webkit-mask-image:linear-gradient(0deg,#000 60%,transparent 100%);mask-image:linear-gradient(0deg,#000 60%,transparent 100%)}"
  + ".al-orb{position:absolute;border-radius:50%;will-change:transform}"
  + ".al-o1{width:380px;height:380px;right:-60px;top:-150px;background:radial-gradient(circle,rgba(255,255,255,.85),rgba(255,255,255,0) 65%);animation:al-o1 14s ease-in-out infinite}"
  + ".al-o2{width:420px;height:420px;left:-160px;top:90px;background:radial-gradient(circle,rgba(120,128,140,.28),rgba(255,255,255,0) 65%);animation:al-o2 17s ease-in-out infinite}"
  + ".al-wave{position:absolute;left:0;bottom:40px;width:200%;height:120px;animation:al-w 16s linear infinite}"
  + ".al-beam{position:absolute;left:0;top:-100px;width:60px;height:700px;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.45),rgba(255,255,255,0));animation:al-b 7s 1s ease-in-out infinite;opacity:0}"
  + ".al-seal{animation:al-spin 24s linear infinite}"
  + ".al-knob{transition:transform .35s cubic-bezier(.2,.8,.2,1)}.al-drag .al-knob{transition:none}"
  + ".al-idle .al-knob{animation:al-nudge 3s 4s ease-in-out infinite}"
  + ".al-label{color:transparent;background:linear-gradient(100deg," + INK + " 40%,#7A7F87 50%," + INK + " 60%) 0 0/300% 100%;-webkit-background-clip:text;background-clip:text;animation:al-sheen 3.5s linear infinite}"
  + ".al-track:focus-visible{outline:3px solid " + ORANGE + ";outline-offset:3px}"
  + ".al-root:not(.al-shown) .al-rv{opacity:0}.al-shown .al-rv{animation:al-up .6s cubic-bezier(.2,.8,.2,1) both}.al-shown .al-rv2{animation-delay:.12s}.al-shown .al-rv3{animation-delay:.9s}"
  + "@keyframes al-up{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}"
  + "@keyframes al-o1{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(-90px,60px) scale(1.2)}}"
  + "@keyframes al-o2{0%,100%{transform:translate(0,0) scale(1.1)}50%{transform:translate(80px,-50px) scale(.9)}}"
  + "@keyframes al-w{from{transform:translateX(0)}to{transform:translateX(-50%)}}"
  + "@keyframes al-b{0%{transform:translateX(-260px) rotate(-24deg);opacity:0}15%,55%{opacity:1}70%,100%{transform:translateX(560px) rotate(-24deg);opacity:0}}"
  + "@keyframes al-spin{to{transform:rotate(360deg)}}"
  + "@keyframes al-nudge{0%,70%,100%{transform:none}80%{transform:translateX(26px)}90%{transform:none}}"
  + "@keyframes al-sheen{from{background-position:150% 0}to{background-position:-150% 0}}"
  + "@media (prefers-reduced-motion:reduce){.al-orb,.al-wave,.al-beam,.al-seal,.al-label,.al-idle .al-knob,.al-shown .al-rv{animation:none!important;opacity:1}.al-beam{opacity:0!important}.al-label{color:" + INK + "}}";

const CHEVRONS = '<svg width="22" height="12" viewBox="0 0 22 12" aria-hidden="true" fill="none" stroke="rgba(17,17,19,.5)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l4 4-4 4M9 2l4 4-4 4M16 2l4 4-4 4"/></svg>';
const WAVE = '<svg viewBox="0 0 780 120" width="100%" height="120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40 C 97 0, 292 80, 390 40 C 487 0, 682 80, 780 40 V 120 H 0 Z" fill="rgba(255,255,255,.22)"/></svg>';

function Seal() {
  const mark = LOGO_MARK_SVG.replace('width="1124" height="640"', 'width="20" height="12"');
  return h("div", { "aria-hidden": true, style: { position: "relative", width: 84, height: 84, flex: "none" } },
    h("div", { className: "al-seal", style: { position: "absolute", inset: 0 }, dangerouslySetInnerHTML: { __html: '<svg viewBox="0 0 92 92" width="84" height="84"><defs><path id="al-sc" d="M46,46 m-35,0 a35,35 0 1,1 70,0 a35,35 0 1,1 -70,0"/></defs><text font-family="Inter, sans-serif" font-size="7.6" font-weight="600" letter-spacing="1.6" fill="' + INK + '"><textPath href="#al-sc" textLength="214" lengthAdjust="spacingAndGlyphs">' + SEAL + "</textPath></text></svg>" } }),
    h("div", { style: { position: "absolute", left: 23, top: 23, width: 38, height: 38, borderRadius: 19, background: "rgba(255,255,255,.55)", border: "1px solid rgba(255,255,255,.8)", display: "flex", alignItems: "center", justifyContent: "center" }, dangerouslySetInnerHTML: { __html: mark } }));
}

type Point = { clientX: number; pointerId: number };
type Track = { getBoundingClientRect(): { width: number }; setPointerCapture?(id: number): void };

const ARROW = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#E5640F" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/** Glass slide-to-sign-in. A slide past 70%, a tap, or Enter/Space all call onGo once.
 * `icon` "google" (default) shows the Google mark; "arrow" is for sign-ins that are not Google. */
export function SlideToSignIn({ label, busy, onGo, testID, icon = "google", busyLabel = "Opening Google" }: { label: string; busy: boolean; onGo: () => void; testID?: string; icon?: "google" | "arrow"; busyLabel?: string }) {
  const track = useRef<Track | null>(null);
  const drag = useRef<{ start: number; max: number; moved: number } | null>(null);
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  useEffect(() => { if (!busy) setX(0); }, [busy]);
  const go = (max: number) => { if (busy) return; setX(max); onGo(); };
  const maxOf = () => Math.max(0, (track.current?.getBoundingClientRect().width ?? 0) - KNOB - 12);
  return h("div", {
    ref: (el: unknown) => { track.current = el as Track | null; },
    role: "button", tabIndex: 0, "aria-label": label, "aria-busy": busy, "data-testid": testID,
    className: "al-track" + (dragging ? " al-drag" : "") + (!busy && x === 0 ? " al-idle" : ""),
    onKeyDown: (e: { key: string; preventDefault(): void }) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(maxOf()); } },
    onPointerDown: (e: Point) => { if (busy) return; drag.current = { start: e.clientX, max: maxOf(), moved: 0 }; setDragging(true); try { track.current?.setPointerCapture?.(e.pointerId); } catch { /* fine */ } },
    onPointerMove: (e: Point) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.start; d.moved = Math.max(d.moved, Math.abs(dx)); setX(Math.min(d.max, Math.max(0, dx))); },
    onPointerUp: (e: Point) => { const d = drag.current; drag.current = null; setDragging(false); if (!d) return; const dx = Math.min(d.max, Math.max(0, e.clientX - d.start)); if (d.moved < 8 || dx > d.max * 0.7) go(d.max); else setX(0); },
    onPointerCancel: () => { drag.current = null; setDragging(false); setX(0); },
    style: { position: "relative", height: 64, borderRadius: 32, background: "rgba(255,255,255,.28)", border: "1px solid rgba(255,255,255,.75)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.8), 0 10px 30px rgba(40,44,52,.14)", WebkitBackdropFilter: "blur(18px) saturate(1.6)", backdropFilter: "blur(18px) saturate(1.6)", overflow: "hidden", cursor: busy ? "progress" : "grab", touchAction: "none", userSelect: "none", WebkitUserSelect: "none", fontFamily: FONT },
  },
    h("div", { className: busy ? "" : "al-label", style: { position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: `0 34px 0 ${KNOB + 4}px`, fontSize: 15, fontWeight: 600, color: INK, opacity: Math.max(0.2, 1 - x / 160), pointerEvents: "none" } }, busy ? busyLabel : label),
    h("div", { "aria-hidden": true, style: { position: "absolute", right: 18, top: 0, bottom: 0, display: "flex", alignItems: "center", pointerEvents: "none" }, dangerouslySetInnerHTML: { __html: CHEVRONS } }),
    h("div", { className: "al-knob", "aria-hidden": true, style: { position: "absolute", left: 6, top: 6, width: KNOB, height: KNOB, borderRadius: KNOB / 2, background: "#FFFFFF", boxShadow: "0 4px 14px rgba(40,44,52,.22)", display: "flex", alignItems: "center", justifyContent: "center", transform: `translateX(${x}px)`, pointerEvents: "none" }, dangerouslySetInnerHTML: { __html: icon === "arrow" ? ARROW : G } }));
}

/** `action` is the sign-in control (normally a SlideToSignIn); `children` are small extras under the note. */
export function LoginLive({ kicker, line1, line2, note, action, children }: { kicker: string; line1: string; line2: string; note: string; action: ReactNode; children?: ReactNode }) {
  // Order on open: logo splash, then the text rises, then the car drives in.
  const [shown, setShown] = useState(false);
  const [ready, setReady] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const onDone = () => { setShown(true); timer.current = setTimeout(() => setReady(true), 500); };
  const col = { position: "relative", width: "100%", maxWidth: 440, margin: "0 auto", padding: `0 ${SIDE}px`, boxSizing: "border-box" } as const;
  return h("div", { className: "al-root" + (shown ? " al-shown" : ""), style: { height: "100dvh", overflowY: "auto", overflowX: "hidden", background: "#FFFFFF", fontFamily: FONT, color: INK, display: "flex", flexDirection: "column" } },
    h("style", { dangerouslySetInnerHTML: { __html: CSS } }),
    h(LoginIntro, { onDone }),
    // Sky, logo, badge and headline
    h("div", { style: { position: "relative", flexShrink: 0 } },
      h("div", { "aria-hidden": true, className: "al-sky" }, h("div", { className: "al-orb al-o1" }), h("div", { className: "al-orb al-o2" }), h("div", { className: "al-wave", dangerouslySetInnerHTML: { __html: WAVE + WAVE } }), h("div", { className: "al-beam" })),
      h("div", { style: { ...col, paddingTop: "calc(18px + env(safe-area-inset-top, 0px))" } },
        h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
          h("div", { style: { width: Math.round((26 * 2984) / 640), height: 26, marginLeft: -4, overflow: "hidden" } }, shown ? h(AnimatedWordmark, { onDark: false, height: 26, id: "allive" }) : null),
          h(Seal)),
        h("div", { className: "al-rv", style: { marginTop: 34, fontSize: 12, fontWeight: 600, letterSpacing: "0.2em", textTransform: "uppercase", color: "#3A3F47" } }, kicker),
        h("h1", { className: "al-rv al-rv2", style: { margin: "12px 0 0", fontSize: "clamp(46px, 15.5vw, 62px)", lineHeight: 1, fontWeight: 800, letterSpacing: "-0.035em", fontFamily: DISPLAY } },
          h("span", { style: { display: "block" } }, line1), h("span", { style: { display: "block", color: ORANGE } }, line2)))),
    // The car, on clean white so it keeps its true colours
    h("div", { "aria-hidden": true, style: { flex: "1 0 auto", display: "flex", alignItems: "center", minHeight: 210, position: "relative" } },
      h("div", { style: { ...col, padding: 0, overflow: "visible" } }, h("div", { style: { width: "133%", marginLeft: "-15%" } }, h(LoginCar, { flat: true, play: ready })))),
    // Slide button, note and any extras
    h("div", { style: { position: "relative", flexShrink: 0 } },
      h("div", { "aria-hidden": true, className: "al-low" }),
      h("div", { className: "al-rv al-rv3", style: { ...col, paddingTop: 8, paddingBottom: "calc(24px + env(safe-area-inset-bottom, 0px))", display: "flex", flexDirection: "column", gap: 12 } },
        action,
        h("div", { style: { fontSize: 11, lineHeight: 1.5, color: SOFT, textAlign: "center" } }, note),
        children)));
}
