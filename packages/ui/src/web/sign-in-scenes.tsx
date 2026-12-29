// The three sign-in scenes (owner approved, 24 Dec 2026): Customer opens on the car in the studio (live since 29 Dec 2026), Team types the PIN
// onto a number plate until the headlights come on, Office rolls the studio shutter up.
// Plain DOM elements, so they render the same under react-native-web and Next. Class names start with "si-": ad blockers
// hide anything that starts with "ad-". Pictures live in each app's public/sign-in folder.
// 3D car: "Car Concept" by Khronos contributors from a model by Unity Fan, CC BY 4.0. Credit is shown in About.
import { useEffect, useState, type ReactNode } from "react";

/** The makers of every 3D car in the three apps. Models and links: apps/customer/assets/imagery/ATTRIBUTION.md. */
export const CAR_CREDIT = "3D cars by RahulD, ShreyanshChaurasia_12, MattDoesBlender, marcianozx, r34maxpro, ansari_studios, _.Animatified._, 3DShowroom, tonielpro520, Khronos contributors and Unity Fan, CC BY 4.0, changed by AutoDeck";

const INK = "#17191D";
const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";
const DISPLAY = "Montserrat, var(--ad-font-display, Inter), Inter, sans-serif";
const PILL = `.si-go{width:100%;height:52px;border:0;border-radius:26px;margin:0;padding:0 20px;display:flex;align-items:center;justify-content:center;gap:10px;font:700 16px/1 ${FONT};white-space:nowrap;cursor:pointer;background:#fff;color:${INK};box-shadow:none;transition:transform .12s;-webkit-tap-highlight-color:transparent}`
  + ".si-go:hover:not(:disabled){background:#fff}.si-go:active{transform:scale(.97)}.si-go:disabled{cursor:progress;opacity:1;color:#4F5661}.si-go.si-dark{background:#17191D;color:#fff}"
  + ".si-go:focus-visible,.si-key:focus-visible,.si-link:focus-visible{outline:3px solid #E5640F;outline-offset:3px}"
  + "@media (prefers-reduced-motion:reduce){.si-scene *,.si-over,.si-over *{transition:none!important;animation:none!important}}";
const G = '<path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>';

// This package builds without the DOM library; describe the few browser calls used here.
type KeyPress = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: { tagName?: string } | null };
type Meta = { getAttribute(k: string): string | null; setAttribute(k: string, v: string): void };
type Browser = {
  document?: { querySelector(q: string): Meta | null };
  matchMedia?: (q: string) => { matches: boolean };
  addEventListener(n: string, f: (e: KeyPress) => void): void;
  removeEventListener(n: string, f: (e: KeyPress) => void): void;
  setTimeout(f: () => void, ms: number): number;
  clearTimeout(id: number): void;
};
const browser = (): Browser | null => ((globalThis as { window?: Browser }).window ?? null);
export const reducedMotion = (): boolean => { try { return browser()?.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true; } catch { return false; } };

/** The phone's status bar takes the scene's colour while a sign-in scene is open, then goes back. */
function useBarColour(colour: string) {
  useEffect(() => {
    const meta = browser()?.document?.querySelector?.('meta[name="theme-color"]');
    if (!meta) return;
    const before = meta.getAttribute("content");
    meta.setAttribute("content", colour);
    return () => { if (before) meta.setAttribute("content", before); };
  }, [colour]);
}

/** The one main button of a sign-in scene. White on the dark scenes, dark on the light one. */
export function SignInButton({ label, busyLabel, busy = false, onGo, testID, dark = false, google = true }: { label: string; busyLabel?: string; busy?: boolean; onGo: () => void; testID?: string; dark?: boolean; google?: boolean }) {
  return (
    <button type="button" className={"si-go" + (dark ? " si-dark" : "")} disabled={busy} aria-busy={busy} data-testid={testID} onClick={() => { if (!busy) onGo(); }}>
      {google ? <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" style={{ flex: "none" }} dangerouslySetInnerHTML={{ __html: G }} /> : null}
      <span>{busy ? busyLabel ?? label : label}</span>
    </button>
  );
}

/** A problem in plain words, readable on every scene. */
export function SignInAlert({ children }: { children: ReactNode }) {
  return <div role="alert" style={{ background: "#fff", color: "#A3211B", borderRadius: 16, padding: "12px 16px", font: `500 14px/1.45 ${FONT}`, textAlign: "center" }}>{children}</div>;
}

const STUDIO_CSS = PILL
  + "@font-face{font-family:Michroma;src:url(/fonts/michroma-letters.woff2) format('woff2');font-display:swap}"
  + `.si-studio{position:absolute;inset:0;overflow:auto;touch-action:pan-y;background:#0B0D10;color:#fff;font-family:${FONT}}`
  + ".si-studio .si-pic{position:fixed;inset:0;width:100%;height:100%;object-fit:cover;object-position:center}"
  + ".si-studio .si-live{animation:si-in .5s ease both}@keyframes si-in{from{opacity:0}}"
  + ".si-studio .si-still{transform:translateY(-5.5%) scale(1.14)}"
  + ".si-studio .si-shade{position:fixed;inset:0;pointer-events:none;background:linear-gradient(rgba(11,13,16,.82),rgba(11,13,16,.5) 50px,rgba(11,13,16,0) 112px),linear-gradient(rgba(11,13,16,0) 50%,rgba(11,13,16,.62) 72%,rgba(11,13,16,.94))}"
  + ".si-studio .si-col{position:relative;min-height:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;padding:calc(26px + env(safe-area-inset-top,0px)) 24px calc(10px + env(safe-area-inset-bottom,0px))}"
  + ".si-studio .si-mark{display:block;width:150px;height:13px}"
  + ".si-studio .si-low{margin-top:auto;width:100%;max-width:400px;display:flex;flex-direction:column;gap:8px}"
  + ".si-studio h1{margin:0 0 14px;text-align:center;white-space:nowrap;font:400 clamp(20px,6.7vw,30px)/1.2 Michroma,Inter,sans-serif;letter-spacing:-.045em;color:#fff}"
  + "@media (min-width:760px) and (min-aspect-ratio:1/1){.si-studio .si-still{transform:translateX(-5%) scale(1.12)}.si-studio .si-shade{background:linear-gradient(90deg,rgba(11,13,16,.86),rgba(11,13,16,.55) 30%,rgba(11,13,16,0) 56%)}.si-studio .si-col{align-items:flex-start;padding:44px clamp(48px,6vw,104px)}.si-studio .si-low{max-width:360px;margin:auto 0}.si-studio h1{text-align:left;font-size:clamp(30px,2.7vw,42px);margin-bottom:22px}}";

/** Customer: the car in our studio (`scene`, drawn by the app), one line and one button. */
export function StudioSignIn({ title, scene, action, children }: { title: string; scene: ReactNode; action: ReactNode; children?: ReactNode }) {
  useBarColour("#0B0D10");
  return (
    <div className="si-scene si-studio">
      <style dangerouslySetInnerHTML={{ __html: STUDIO_CSS }} />
      {scene}
      <div className="si-shade" />
      <div className="si-col">
        <img className="si-mark" src="/sign-in/wordmark.svg" alt="AutoDeck" width={150} height={13} />
        <div className="si-low"><h1>{title}</h1>{action}{children}</div>
      </div>
    </div>
  );
}

const PLATE_CSS = PILL
  + `.si-plate{position:absolute;inset:0;overflow:auto;background:#C4C9CF;color:${INK};font-family:${FONT};display:flex;justify-content:center}`
  + ".si-plate .si-col{--w:min(100vw,440px);position:relative;width:100%;max-width:440px;min-height:100%;display:flex;flex-direction:column;background:#AEB3B9;overflow:hidden}"
  + ".si-plate .si-top{position:relative;flex:0 1 calc(var(--w)*.9556);min-height:190px;overflow:hidden}"
  + ".si-plate .si-car{position:absolute;left:0;bottom:0;width:100%;aspect-ratio:900/860}.si-plate .si-car img{position:absolute;inset:0;width:100%;height:100%}"
  + ".si-plate .si-on,.si-plate .si-glow{opacity:0;will-change:opacity;transition:opacity .26s cubic-bezier(.2,.7,.2,1)}.si-plate.si-lit .si-on{opacity:1}.si-plate.si-lit .si-glow{opacity:.95}"
  + ".si-plate .si-glow{position:absolute;left:0;right:0;top:30%;height:36%;background:radial-gradient(closest-side at 14% 45%,#fff,rgba(255,255,255,0)),radial-gradient(closest-side at 86% 45%,#fff,rgba(255,255,255,0))}"
  + `.si-plate .si-no{position:absolute;left:19%;top:60.7%;width:62%;height:13.6%;box-sizing:border-box;border-radius:6px;background:linear-gradient(#FDFDFB,#E9E9E4);box-shadow:inset 0 0 0 1.5px ${INK},0 0 0 3px #F4F4F0,0 5px 10px -2px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;gap:7px;font:800 clamp(18px,6.1vw,26px)/1 ${DISPLAY};letter-spacing:.5px;padding-left:16px;white-space:nowrap}`
  + ".si-plate .si-ind{position:absolute;left:5px;bottom:6px;font:700 7px/1 Inter,sans-serif;color:#1B4FA8;letter-spacing:.3px}.si-plate .si-ind:before{content:'';position:absolute;left:2px;bottom:18px;width:9px;height:9px;border-radius:50%;box-shadow:inset 0 0 0 1.5px #1B4FA8}"
  + `.si-plate .si-slot{width:14px;height:24px;display:inline-grid;place-items:center;margin-left:4px;border-bottom:2.5px solid #9A9FA7}.si-plate .si-slot.si-full{border-color:${INK}}.si-plate .si-slot:after{content:'';width:10px;height:10px;border-radius:50%;background:${INK};opacity:0;transform:scale(.4);transition:transform .14s cubic-bezier(.2,.7,.2,1),opacity .1s}.si-plate .si-slot.si-full:after{opacity:1;transform:none}`
  + ".si-plate.si-wrong .si-no{animation:si-shake .36s ease-in-out}@keyframes si-shake{20%,60%{transform:translateX(-7px)}40%,80%{transform:translateX(7px)}}"
  + ".si-plate .si-panel{position:relative;flex:1 0 auto;margin-top:-26px;box-sizing:border-box;background:#F4F6F8;border-radius:26px 26px 0 0;padding:16px 20px calc(16px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column}"
  + `.si-plate h1{margin:0;text-align:center;font:800 21px/1.25 ${DISPLAY};letter-spacing:-.4px;color:${INK}}`
  + ".si-plate .si-line{min-height:44px;display:flex;align-items:center;justify-content:center;gap:4px;margin:0;text-align:center;font-size:14px;line-height:1.35;color:#4F5661}.si-plate .si-line.si-bad{color:#A3211B;font-weight:600}"
  + `.si-link{border:0;background:none;margin:0;padding:0 8px;min-height:44px;font:600 14px/1 ${FONT};color:#A33F04;cursor:pointer;white-space:nowrap}.si-link:hover:not(:disabled){background:none}`
  + `.si-plate .si-mobile{width:100%;height:48px;box-sizing:border-box;margin:8px 0 12px;border:1px solid #CBD1DA;border-radius:15px;background:#fff;text-align:center;font:700 20px/1 ${DISPLAY};letter-spacing:1.5px;color:${INK}}.si-plate .si-mobile::placeholder{color:#6A717C;font:500 16px/1 ${FONT};letter-spacing:0}`
  + ".si-plate .si-keys{flex:1;display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:clamp(46px,10.4vh,84px);align-content:space-between;gap:8px}"
  + `.si-key{border:0;margin:0;padding:0;border-radius:15px;background:#fff;box-shadow:inset 0 0 0 1px #CBD1DA;font:700 21px/1 ${DISPLAY};color:${INK};cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.si-key{transition:transform .12s cubic-bezier(.2,.7,.2,1)}.si-key:active{background:#E3E7EC;transform:scale(.96)}.si-key.si-word{font:600 14px/1 ${FONT}}`
  + "@media (min-width:760px){.si-plate{align-items:center}.si-plate .si-col{min-height:0;height:min(100%,820px);border-radius:32px;box-shadow:0 40px 70px -40px rgba(23,25,29,.55)}}";

/** Team: the front of a car on the bay floor with a panel below it. */
export function PlateScene({ filled = 0, lit = false, wrong = false, children }: { filled?: number; lit?: boolean; wrong?: boolean; children: ReactNode }) {
  useBarColour("#B4B8BD");
  return (
    <div className={"si-scene si-plate" + (lit ? " si-lit" : "") + (wrong ? " si-wrong" : "")}>
      <style dangerouslySetInnerHTML={{ __html: PLATE_CSS }} />
      <div className="si-col">
        <div className="si-top" aria-hidden="true">
          <div className="si-car">
            <img src="/sign-in/lights-off.webp" alt="" /><img className="si-on" src="/sign-in/lights-on.webp" alt="" decoding="sync" /><span className="si-glow" />
            <div className="si-no"><span className="si-ind">IND</span>GJ 01 AD<span>{[0, 1, 2, 3].map((i) => <i key={i} className={"si-slot" + (i < filled ? " si-full" : "")} />)}</span></div>
          </div>
        </div>
        <div className="si-panel">{children}</div>
      </div>
    </div>
  );
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
/** Big keys for a gloved or wet thumb. A real keyboard works too: digits, Backspace and Escape. */
export function KeyPad({ onDigit, onBack, onClear, onForgot, disabled = false }: { onDigit: (d: string) => void; onBack: () => void; onClear: () => void; onForgot?: () => void; disabled?: boolean }) {
  useEffect(() => {
    const w = browser();
    if (!w?.addEventListener || disabled) return;
    const press = (e: KeyPress) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target?.tagName === "INPUT") return;
      if (/^\d$/.test(e.key)) onDigit(e.key); else if (e.key === "Backspace") onBack(); else if (e.key === "Escape") onClear();
    };
    w.addEventListener("keydown", press);
    return () => w.removeEventListener("keydown", press);
  }, [onDigit, onBack, onClear, disabled]);
  const digit = (d: string) => <button key={d} type="button" className="si-key" disabled={disabled} onClick={() => onDigit(d)}>{d}</button>;
  return (
    <div className="si-keys">
      {KEYS.map(digit)}
      {onForgot ? <button type="button" className="si-key si-word" disabled={disabled} onClick={onForgot}>Forgot</button> : <span />}
      {digit("0")}
      <button type="button" className="si-key si-word" disabled={disabled} onClick={onClear}>Clear</button>
    </div>
  );
}

const SHUTTER_CSS = PILL
  + `.si-shutter{position:fixed;inset:0;display:flex;flex-direction:column;background:#17191D;color:#fff;font-family:${FONT}}`
  + ".si-roll{position:relative;flex:1 1 0;min-height:160px;overflow:hidden;background:#2A2E36;box-shadow:0 3px 5px rgba(0,0,0,.6);z-index:1}.si-roll img{position:absolute;left:0;bottom:0;width:100%;height:100%;object-fit:cover;object-position:center bottom}"
  + ".si-floor{flex:none;background:linear-gradient(#FFE3C2,#6B5A4D 3px,#34343A 24%,#1D1F23 64%,#17191D);padding:52px 20px calc(18px + env(safe-area-inset-bottom,0px))}.si-floor>div{width:100%;max-width:380px;margin:0 auto;display:flex;flex-direction:column;gap:12px}"
  + `.si-floor p{margin:0;min-height:32px;display:grid;place-items:center;text-align:center;font:500 14px/1.4 ${FONT};color:#E3E6EA}.si-floor label{font:600 15px/1.4 ${FONT};color:#fff}`
  + `.si-floor input{width:100%;height:52px;box-sizing:border-box;border:0;border-radius:16px;background:#fff;color:${INK};text-align:center;font:700 20px/1 ${DISPLAY};letter-spacing:4px}`
  + ".si-over{position:fixed;inset:0;z-index:9999;pointer-events:none;overflow:hidden}.si-over .si-roll{background:none;position:absolute;left:0;right:0;top:0;will-change:transform;transition:transform .8s cubic-bezier(.6,.05,.3,1)}.si-over .si-ground{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(#FFE3C2,#6B5A4D 3px,#34343A 24%,#1D1F23 64%,#17191D);will-change:opacity;transition:opacity .3s}"
  + ".si-over.si-up .si-roll{transform:translateY(-104%)}.si-over.si-up .si-ground{opacity:0}";
const Shutter = () => <picture><source media="(min-aspect-ratio: 11/20)" srcSet="/sign-in/shutter-wide.webp" /><img src="/sign-in/shutter.webp" alt="" decoding="sync" /></picture>;

/** Office: the studio shutter, closed. `ShutterOpening` rolls it up over the first page. */
export function ShutterSignIn({ children }: { children: ReactNode }) {
  useBarColour("#3A3F49");
  return (
    <div className="si-scene si-shutter">
      <style dangerouslySetInnerHTML={{ __html: SHUTTER_CSS }} />
      <h1 style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)", margin: 0 }}>AutoDeck Office</h1>
      <div className="si-roll" data-shutter=""><Shutter /></div>
      <div className="si-floor"><div>{children}</div></div>
    </div>
  );
}

/** Held over the app while the first page loads behind it, then rolled up. `height` is where the closed shutter ended. */
export function ShutterOpening({ height, open, onGone }: { height: number; open: boolean; onGone: () => void }) {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const w = browser();
    if (!open || !w) return;
    const a = w.setTimeout(() => setUp(true), 60), b = w.setTimeout(onGone, 960);
    return () => { w.clearTimeout(a); w.clearTimeout(b); };
  }, [open, onGone]);
  return (
    <div className={"si-over" + (up ? " si-up" : "")} aria-hidden="true">
      <style dangerouslySetInnerHTML={{ __html: SHUTTER_CSS }} />
      <div className="si-ground" style={{ top: height }} />
      <div className="si-roll" style={{ height }}><Shutter /></div>
    </div>
  );
}
