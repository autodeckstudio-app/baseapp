// The sign-in page layout shared by Customer, Studio and Admin on the web: wordmark and a small label on top, a big
// headline, the car driving in, service cards you can swipe, then the sign-in buttons. White page, one orange button.
// Plain DOM elements (createElement), so it renders the same under react-native-web and Next.
import { createElement as h, type ReactNode } from "react";
import { AnimatedWordmark } from "./LoginIntro.js";
import { LoginCar, LOGIN_CAR_CREDIT } from "./LoginCar.js";

const CARDS: { title: string; line: string; image: string }[] = [
  { title: "Wash", line: "Gentle, careful", image: "/login-cards/wash-and-care.jpg" },
  { title: "Detailing", line: "Deep clean and shine", image: "/login-cards/detailing.jpg" },
  { title: "Ceramic coating", line: "Gloss that lasts", image: "/login-cards/ceramic-coating.jpg" },
  { title: "Paint protection", line: "Film over the paint", image: "/login-cards/paint-protection.jpg" },
];
const INK = "#1D1B26";
const SIDE = 24;
const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";
// Pins the layout against host-page CSS (Admin ships global rules for svg, buttons and transforms).
const PIN = ".ad-h1{font-synthesis:none;-webkit-text-stroke:0!important;text-shadow:none!important;font-variation-settings:normal!important}.ad-wm{display:block;overflow:hidden}.ad-wm>div>svg{display:block;width:100%;height:100%}"
  + ".ad-bg{position:absolute;inset:0;overflow:hidden;pointer-events:none;background:linear-gradient(180deg,#FFFFFF 0%,#FCF8F4 55%,#FFFFFF 100%)}"
  + ".ad-blob{position:absolute;border-radius:50%;filter:blur(60px);will-change:transform}"
  + ".ad-b1{width:360px;height:360px;left:-120px;top:120px;background:rgba(242,122,26,.13);animation:ad-d1 22s ease-in-out infinite alternate}"
  + ".ad-b2{width:420px;height:420px;right:-170px;top:420px;background:rgba(110,120,170,.12);animation:ad-d2 26s ease-in-out infinite alternate}"
  + ".ad-b3{width:300px;height:300px;left:30%;bottom:-120px;background:rgba(242,150,60,.10);animation:ad-d1 30s ease-in-out infinite alternate-reverse}"
  + ".ad-grid{position:absolute;inset:0;background-image:linear-gradient(rgba(29,27,38,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(29,27,38,.035) 1px,transparent 1px);background-size:44px 44px;-webkit-mask-image:radial-gradient(ellipse at 50% 35%,#000 0%,transparent 70%);mask-image:radial-gradient(ellipse at 50% 35%,#000 0%,transparent 70%);animation:ad-g 18s linear infinite}"
  + ".ad-ring{position:absolute;left:50%;bottom:6%;width:60%;height:26%;margin-left:-30%;border:1px solid rgba(242,122,26,.35);border-radius:50%;opacity:0;animation:ad-r 7s ease-out infinite}"
  + ".ad-ring.r2{animation-delay:2.33s}.ad-ring.r3{animation-delay:4.66s}"
  + ".ad-carv{mix-blend-mode:multiply;-webkit-mask-image:radial-gradient(ellipse 62% 70% at 50% 50%,#000 60%,transparent 100%);mask-image:radial-gradient(ellipse 62% 70% at 50% 50%,#000 60%,transparent 100%)}"
  + "@keyframes ad-d1{from{transform:translate(0,0) scale(1)}to{transform:translate(90px,60px) scale(1.15)}}"
  + "@keyframes ad-d2{from{transform:translate(0,0) scale(1.1)}to{transform:translate(-100px,-50px) scale(.95)}}"
  + "@keyframes ad-g{from{background-position:0 0,0 0}to{background-position:0 44px,44px 0}}"
  + "@keyframes ad-r{0%{transform:scale(.55);opacity:0}15%{opacity:.8}100%{transform:scale(1.7);opacity:0}}"
  + "@media (prefers-reduced-motion:reduce){.ad-blob,.ad-grid,.ad-ring{animation:none}.ad-ring{opacity:.35}}";

function Card({ n, c }: { n: number; c: (typeof CARDS)[number] }) {
  const abs = { position: "absolute", left: 18 } as const;
  return h("div", { style: { flex: "0 0 160px", height: 224, borderRadius: 28, position: "relative", overflow: "hidden", color: "#fff", backgroundImage: `url(${c.image})`, backgroundSize: "cover", backgroundPosition: "center" } },
    h("div", { style: { position: "absolute", inset: 0, background: "rgba(20,20,28,0.38)" } }),
    h("div", { style: { ...abs, top: 18, fontSize: 12, fontWeight: 700, letterSpacing: "0.1em" } }, String(n).padStart(2, "0")),
    h("div", { style: { position: "absolute", right: 18, top: 20, width: 9, height: 9, borderRadius: 5, background: "#F27A1A" } }),
    h("div", { style: { ...abs, bottom: 40, fontSize: 20, fontWeight: 700 } }, c.title),
    h("div", { style: { ...abs, bottom: 18, fontSize: 12.5, opacity: 0.92 } }, c.line));
}

export function LoginShowcase({ label, title, children, topRight, hideCredit, titleWeight = 700 }: { titleWeight?: number; label?: string; title: string; children: ReactNode; topRight?: ReactNode; hideCredit?: boolean }) {
  // Live background (soft drifting light, faint grid), then the content column. The car sits in the flow, centred, with its
  // white multiplied away so the background shows through.
  return h("div", { style: { position: "relative", overflow: "hidden", isolation: "isolate", minHeight: "100vh", background: "#FFFFFF", color: INK, display: "flex", justifyContent: "center", fontFamily: FONT } },
    h("style", { dangerouslySetInnerHTML: { __html: PIN } }),
    h("div", { "aria-hidden": true, className: "ad-bg" }, h("div", { className: "ad-blob ad-b1" }), h("div", { className: "ad-blob ad-b2" }), h("div", { className: "ad-blob ad-b3" }), h("div", { className: "ad-grid" })),
    h("div", { style: { position: "relative", width: "100%", maxWidth: 440, minWidth: 0, display: "flex", flexDirection: "column", padding: `calc(32px + env(safe-area-inset-top, 0px)) ${SIDE}px calc(32px + env(safe-area-inset-bottom, 0px))` } },
      h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 36 } },
        h("div", { className: "ad-wm", style: { width: Math.round((30 * 2984) / 640), height: 30, marginLeft: -6, flex: "none" } }, h(AnimatedWordmark, { onDark: false, height: 30, id: "adshow" })),
        topRight ?? (label ? h("span", { style: { fontSize: 14, fontWeight: 700, color: "#625D70", fontFamily: FONT } }, label) : null)),
      h("h1", { className: "ad-h1", style: { margin: "40px 0 0", fontSize: 38, lineHeight: 1.08, fontWeight: titleWeight, letterSpacing: "-0.02em", fontFamily: FONT } }, title),
      h("div", { "aria-hidden": true, style: { position: "relative", margin: `20px -${SIDE}px 0`, aspectRatio: "1200 / 490", overflow: "hidden", pointerEvents: "none" } },
        h("div", { className: "ad-ring" }), h("div", { className: "ad-ring r2" }), h("div", { className: "ad-ring r3" }),
        h("div", { className: "ad-carv", style: { position: "absolute", left: 0, right: 0, top: "-16.5%" } }, h(LoginCar, { flat: true }))),
      h("div", { style: { margin: `24px -${SIDE}px 0`, maxWidth: "100vw", overflowX: "auto", scrollbarWidth: "none", WebkitOverflowScrolling: "touch" } },
        h("div", { style: { display: "flex", gap: 14, padding: `0 ${SIDE}px`, width: "max-content" } }, CARDS.map((c, i) => h(Card, { key: c.title, n: i + 1, c })))),
      h("div", { style: { marginTop: 36, display: "flex", flexDirection: "column", gap: 14, alignItems: "stretch" } }, children),
      hideCredit ? null : h("div", { style: { marginTop: 28, textAlign: "center", fontSize: 11, color: "#8A8696" } }, LOGIN_CAR_CREDIT)));
}
