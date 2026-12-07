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
const PIN = ".ad-wm{display:block;overflow:hidden}.ad-wm>div>svg{display:block;width:100%;height:100%}.ad-car-bg{position:absolute;left:0;right:0;margin-left:auto;margin-right:auto;transform:none}";
const CAR_W = "min(760px, max(100vw, 420px))";

function Card({ n, c }: { n: number; c: (typeof CARDS)[number] }) {
  const abs = { position: "absolute", left: 18 } as const;
  return h("div", { style: { flex: "0 0 160px", height: 224, borderRadius: 28, position: "relative", overflow: "hidden", color: "#fff", backgroundImage: `url(${c.image})`, backgroundSize: "cover", backgroundPosition: "center" } },
    h("div", { style: { position: "absolute", inset: 0, background: "rgba(20,20,28,0.38)" } }),
    h("div", { style: { ...abs, top: 18, fontSize: 12, fontWeight: 700, letterSpacing: "0.1em" } }, String(n).padStart(2, "0")),
    h("div", { style: { position: "absolute", right: 18, top: 20, width: 9, height: 9, borderRadius: 5, background: "#F27A1A" } }),
    h("div", { style: { ...abs, bottom: 40, fontSize: 20, fontWeight: 700 } }, c.title),
    h("div", { style: { ...abs, bottom: 18, fontSize: 12.5, opacity: 0.92 } }, c.line));
}

export function LoginShowcase({ label, title, children, topRight, hideCredit }: { label?: string; title: string; children: ReactNode; topRight?: ReactNode; hideCredit?: boolean }) {
  // The car video is the background layer (full width, centred behind the headline and cards); the sign-in content sits on top.
  return h("div", { style: { position: "relative", overflow: "hidden", minHeight: "100vh", background: "#FFFFFF", color: INK, display: "flex", justifyContent: "center", fontFamily: FONT } },
    h("style", { dangerouslySetInnerHTML: { __html: PIN } }),
    h("div", { "aria-hidden": true, className: "ad-car-bg", style: { top: 118, width: CAR_W, zIndex: 0, pointerEvents: "none" } }, h(LoginCar, { flat: true })),
    h("div", { style: { position: "relative", zIndex: 1, width: "100%", maxWidth: 440, minWidth: 0, display: "flex", flexDirection: "column", padding: `calc(32px + env(safe-area-inset-top, 0px)) ${SIDE}px calc(24px + env(safe-area-inset-bottom, 0px))` } },
      h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 36 } },
        h("div", { className: "ad-wm", style: { width: Math.round((30 * 2984) / 640), height: 30, marginLeft: -6, flex: "none" } }, h(AnimatedWordmark, { onDark: false, height: 30, id: "adshow" })),
        topRight ?? (label ? h("span", { style: { fontSize: 14, fontWeight: 700, color: "#625D70", fontFamily: FONT } }, label) : null)),
      h("h1", { style: { margin: "28px 0 0", fontSize: 38, lineHeight: 1.08, fontWeight: 700, letterSpacing: "-0.02em", fontFamily: FONT } }, title),
      h("div", { style: { height: `calc(${CAR_W} * 0.52 - 40px)` } }),
      h("div", { style: { margin: `20px -${SIDE}px 0`, maxWidth: "100vw", overflowX: "auto", scrollbarWidth: "none", WebkitOverflowScrolling: "touch" } },
        h("div", { style: { display: "flex", gap: 14, padding: `0 ${SIDE}px`, width: "max-content" } }, CARDS.map((c, i) => h(Card, { key: c.title, n: i + 1, c })))),
      h("div", { style: { marginTop: 28, display: "flex", flexDirection: "column", gap: 12, alignItems: "stretch" } }, children),
      hideCredit ? null : h("div", { style: { marginTop: 24, textAlign: "center", fontSize: 11, color: "#8A8696" } }, LOGIN_CAR_CREDIT)));
}
