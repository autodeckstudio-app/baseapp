// The sign-in page layout shared by Customer, Studio and Admin on the web: wordmark and a small label on top, a big
// headline, the car driving in, service cards you can swipe, then the sign-in buttons. White page, one orange button.
// Plain DOM elements (createElement), so it renders the same under react-native-web and Next.
import { createElement as h, type ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { AnimatedWordmark, LoginIntro } from "./LoginIntro.js";
import { LoginCar, LOGIN_CAR_CREDIT } from "./LoginCar.js";

const CARDS: { title: string; line: string; image: string }[] = [
  { title: "Wash", line: "Gentle, careful", image: "/login-cards/wash-and-care.jpg" },
  { title: "Detailing", line: "Deep clean and shine", image: "/login-cards/detailing.jpg" },
  { title: "Ceramic coating", line: "Gloss that lasts", image: "/login-cards/ceramic-coating.jpg" },
  { title: "Paint protection", line: "Film over the paint", image: "/login-cards/paint-protection.jpg" },
  { title: "Garage", line: "Service and repairs", image: "/login-cards/garage.jpg" },
];
const INK = "#1D1B26";
const CAR_DELAY_MS = 900;
const SIDE = 24;
const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";
// Pins the layout against host-page CSS (Admin ships global rules for svg, buttons and transforms).
const PIN = "@supports (height:100dvh){.lsx-root{height:100dvh!important}}.lsx-root>div>div>*{flex-shrink:0}.lsx-h1{background:linear-gradient(100deg,#1D1B26 0%,#1D1B26 38%,#6B3B3E 68%,#EC8638 100%);background-size:170% 100%;background-position:55% 0;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;animation:lsx-h 9s ease-in-out infinite alternate;font-synthesis:none;-webkit-text-stroke:0!important;text-shadow:none!important;font-variation-settings:normal!important}.lsx-wm{display:block;overflow:hidden}.lsx-wm>div>svg{display:block;width:100%;height:100%}"
  + ".lsx-bg{position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none}"
  + ".lsx-blob{position:absolute;border-radius:50%;filter:blur(60px);will-change:transform}"
  + ".lsx-b1{width:360px;height:360px;left:-120px;top:120px;background:rgba(236,134,56,.13);animation:lsx-d1 22s ease-in-out infinite alternate}"
  + ".lsx-b2{width:420px;height:420px;right:-170px;top:420px;background:rgba(110,120,170,.12);animation:lsx-d2 26s ease-in-out infinite alternate}"
  + ".lsx-b3{width:300px;height:300px;left:30%;bottom:-120px;background:rgba(242,150,60,.10);animation:lsx-d1 30s ease-in-out infinite alternate-reverse}"
  + ".lsx-grid{position:absolute;inset:0;background-image:linear-gradient(rgba(29,27,38,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(29,27,38,.035) 1px,transparent 1px);background-size:44px 44px;-webkit-mask-image:radial-gradient(ellipse at 50% 35%,#000 0%,transparent 70%);mask-image:radial-gradient(ellipse at 50% 35%,#000 0%,transparent 70%);animation:lsx-g 18s linear infinite}"
  + ".lsx-root:not(.lsx-ready) .lsx-ring{animation-play-state:paused}.lsx-ring{position:absolute;left:50%;bottom:5%;width:84%;height:22%;margin-left:-42%;border:1px solid rgba(236,134,56,.35);border-radius:50%;opacity:0;animation:lsx-r 7s ease-out infinite}"
  + ".lsx-ring.r2{animation-delay:2.33s}.lsx-ring.r3{animation-delay:4.66s}"
  + ".lsx-carv{background:transparent}.lsx-z2{position:relative;z-index:2}"
  + "@keyframes lsx-h{from{background-position:0% 0}to{background-position:100% 0}}@keyframes lsx-d1{from{transform:translate(0,0) scale(1)}to{transform:translate(90px,60px) scale(1.15)}}"
  + "@keyframes lsx-d2{from{transform:translate(0,0) scale(1.1)}to{transform:translate(-100px,-50px) scale(.95)}}"
  + "@keyframes lsx-g{from{background-position:0 0,0 0}to{background-position:0 44px,44px 0}}"
  + "@keyframes lsx-r{0%{transform:scale(.55);opacity:0}15%{opacity:.8}100%{transform:scale(1.7);opacity:0}}"
  + ".lsx-root:not(.lsx-shown) .lsx-rv{opacity:0}.lsx-shown .lsx-rv{animation:lsx-up .4s ease both}.lsx-shown .lsx-rv2{animation-delay:.15s}.lsx-shown .lsx-rv3{animation-delay:.3s}@keyframes lsx-up{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}"
  + "@media (prefers-reduced-motion:reduce){.lsx-rv{animation:none!important;opacity:1!important}.lsx-blob,.lsx-grid,.lsx-ring,.lsx-h1{animation:none}.lsx-ring{opacity:.35}}";

function Card({ n, c }: { n: number; c: (typeof CARDS)[number] }) {
  const abs = { position: "absolute", left: 18 } as const;
  return h("div", { style: { flex: "0 0 160px", flexShrink: 0, height: 208, borderRadius: 28, position: "relative", overflow: "hidden", color: "#fff", backgroundImage: `url(${c.image})`, backgroundSize: "cover", backgroundPosition: "center" } },
    h("div", { style: { position: "absolute", inset: 0, background: "rgba(20,20,28,0.38)" } }),
    h("div", { style: { ...abs, top: 18, fontSize: 12, fontWeight: 700, letterSpacing: "0.1em" } }, String(n).padStart(2, "0")),
    h("div", { style: { position: "absolute", right: 18, top: 20, width: 9, height: 9, borderRadius: 5, background: "#EC8638" } }),
    h("div", { style: { ...abs, bottom: 40, fontSize: 20, fontWeight: 700 } }, c.title),
    h("div", { style: { ...abs, bottom: 18, fontSize: 12.5, opacity: 0.92 } }, c.line));
}

export function LoginShowcase({ label, title, children, topRight, hideCredit, titleWeight = 700 }: { titleWeight?: number; label?: string; title: string; children: ReactNode; topRight?: ReactNode; hideCredit?: boolean }) {
  // Order on open: splash, then the page and service cards fade up, then the car drives in.
  const [shown, setShown] = useState(false);
  const [ready, setReady] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const onDone = () => { setShown(true); timer.current = setTimeout(() => setReady(true), CAR_DELAY_MS); };
  // Live background (soft drifting light, faint grid), then the content column. The car sits in the flow, centred, with its
  // white multiplied away so the background shows through.
  return h("div", { className: "lsx-root" + (shown ? " lsx-shown" : "") + (ready ? " lsx-ready" : ""), style: { height: "100dvh", overflowY: "auto", overflowX: "hidden", background: "#FFFFFF", fontFamily: FONT } },
   h("div", { style: { position: "relative", isolation: "isolate", minHeight: "100%", color: INK, display: "flex", justifyContent: "center" } },
    h("style", { dangerouslySetInnerHTML: { __html: PIN } }),
    h(LoginIntro, { onDone }),
    h("div", { "aria-hidden": true, className: "lsx-bg" }, h("div", { className: "lsx-blob lsx-b1" }), h("div", { className: "lsx-blob lsx-b2" }), h("div", { className: "lsx-blob lsx-b3" }), h("div", { className: "lsx-grid" })),
    h("div", { style: { position: "relative", width: "100%", maxWidth: 440, minWidth: 0, display: "flex", flexDirection: "column", padding: `calc(32px + env(safe-area-inset-top, 0px)) ${SIDE}px calc(32px + env(safe-area-inset-bottom, 0px))` } },
      h("div", { className: "lsx-z2", style: { display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 36 } },
        h("div", { className: "lsx-wm", style: { width: Math.round((30 * 2984) / 640), height: 30, marginLeft: -6, flex: "none" } }, shown ? h(AnimatedWordmark, { onDark: false, height: 30, id: "adshow" }) : null),
        topRight ?? (label ? h("span", { style: { fontSize: 14, fontWeight: 700, color: "#625D70", fontFamily: FONT } }, label) : null)),
      h("div", { "aria-hidden": true, className: "lsx-rv lsx-z2", style: { width: 32, height: 3, borderRadius: 2, background: "#EC8638", marginTop: 48 } }),
      h("h1", { className: "lsx-h1 lsx-rv lsx-z2", style: { margin: "18px 0 0", fontSize: 42, paddingBottom: 4, lineHeight: 1.08, fontWeight: titleWeight, letterSpacing: "-0.02em", fontFamily: FONT } }, title),
      h("div", { "aria-hidden": true, style: { position: "relative", margin: `32px -${SIDE}px 0`, aspectRatio: "1200 / 624", flexShrink: 0, overflow: "visible", pointerEvents: "none" } },
        h("div", { className: "lsx-carv", style: { position: "absolute", left: 0, right: 0, top: 0 } }, h(LoginCar, { flat: true, play: ready }))),
      h("div", { className: "lsx-rv lsx-rv2 lsx-z2", style: { margin: `40px -${SIDE}px 0`, flexShrink: 0, maxWidth: "100vw", overflowX: "auto", scrollbarWidth: "none", WebkitOverflowScrolling: "touch" } },
        h("div", { style: { display: "flex", gap: 14, padding: `0 ${SIDE}px`, width: "max-content" } }, CARDS.map((c, i) => h(Card, { key: c.title, n: i + 1, c })))),
      h("div", { className: "lsx-rv lsx-rv3 lsx-z2", style: { marginTop: 48, display: "flex", flexDirection: "column", gap: 16, alignItems: "stretch" } }, children),
      hideCredit ? null : h("div", { className: "lsx-z2", style: { marginTop: 28, textAlign: "center", fontSize: 11, color: "#8A8696" } }, LOGIN_CAR_CREDIT))));
}
