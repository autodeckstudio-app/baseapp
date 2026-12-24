// Movement for the floor app. The browser runs all of it (transform and opacity only), so it stays smooth on slow phones.
import { Platform } from "react-native";

const CSS = `
@keyframes ad-roll{from{transform:translateX(26px);opacity:0}}
@keyframes ad-drive{from{transform:translate(-50%,190px)}}
@keyframes ad-up{from{transform:translateY(100%)}}
@keyframes ad-down{to{transform:translateY(100%)}}
@keyframes ad-in{from{opacity:0}}
@keyframes ad-out{to{opacity:0}}
.ad-wait{opacity:0}
.ad-roll{animation:ad-roll .5s cubic-bezier(.2,.8,.2,1) both}
.ad-drive{animation:ad-drive .7s cubic-bezier(.2,.8,.2,1) both}
.ad-sheet{animation:ad-up .28s cubic-bezier(.2,.8,.2,1) both;will-change:transform}
.ad-sheet-off{animation:ad-down .2s ease-in both}
.ad-veil{animation:ad-in .24s ease both}
.ad-veil-off{animation:ad-out .2s ease both}
@media(prefers-reduced-motion:reduce){.ad-roll,.ad-drive,.ad-sheet,.ad-sheet-off,.ad-veil,.ad-veil-off{animation-duration:1ms}}
`;

type Doc = { getElementById(i: string): unknown; createElement(t: string): { id: string; textContent: string }; head: { appendChild(n: unknown): void } };

/** Adds the rules once; safe to call from every component that moves. */
export function installFloorMotion(): void {
  const doc = (globalThis as { document?: Doc }).document;
  if (Platform.OS !== "web" || !doc?.head || doc.getElementById("ad-floor-motion")) return;
  const el = doc.createElement("style");
  el.id = "ad-floor-motion";
  el.textContent = CSS;
  doc.head.appendChild(el);
}
