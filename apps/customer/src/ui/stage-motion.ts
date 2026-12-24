// Movement for the studio scenes. The browser runs all of it (transform and opacity only), so it stays smooth on slow phones.
// A phone set to less motion gets the same scenes standing still, with the lights on.
import { Platform } from "react-native";

const CSS = `
.st-off{opacity:0}
.st-tags>*{opacity:1;transition:opacity .3s}
.st-tags.st-wait>*{opacity:0}
.st-fill{transform-origin:0 50%}
@media (prefers-reduced-motion:no-preference){
.st-drive{animation:st-drive 1.25s cubic-bezier(.16,.84,.3,1) both}
.st-strike{animation:st-strike 1s linear both}
.st-late{animation-delay:1.1s}
.st-lift{animation:st-lift .9s .1s ease-out both}
.st-rise{animation:st-rise .45s ease-out both}
.st-tube{animation:st-tube .5s both}
.st-grow{animation:st-grow .8s cubic-bezier(.2,.8,.2,1) both}
.st-bead{animation:st-bead .8s cubic-bezier(.2,.8,.2,1) both}
.st-ghost{animation:st-ghost 1.3s ease-in-out infinite alternate}
.st-press{transition:transform .14s}
.st-press:active{transform:scale(.97)}
@supports (animation-timeline:scroll()){.st-far{animation:st-far linear both;animation-timeline:scroll(nearest);animation-range:0 560px}}
}
@keyframes st-drive{from{transform:translateX(-78%)}to{transform:none}}
@keyframes st-strike{0%{opacity:0}12%{opacity:.55}20%{opacity:.12}34%{opacity:.7}44%{opacity:.35}100%{opacity:1}}
@keyframes st-lift{from{opacity:1}to{opacity:0}}
@keyframes st-rise{from{opacity:0}to{opacity:1}}
@keyframes st-tube{0%{opacity:0}30%{opacity:.7}45%{opacity:.1}100%{opacity:.34}}
@keyframes st-grow{from{transform:scaleX(0)}to{transform:none}}
@keyframes st-bead{from{transform:translateX(-100%)}to{transform:none}}
@keyframes st-ghost{from{opacity:.45}to{opacity:1}}
@keyframes st-far{to{transform:translateY(190px)}}
`;

type Doc = { getElementById(i: string): unknown; createElement(t: string): { id: string; textContent: string }; head: { appendChild(n: unknown): void } };

/** Adds the rules once; safe to call from every component that moves. */
export function installStageMotion(): void {
  const doc = (globalThis as { document?: Doc }).document;
  if (Platform.OS !== "web" || !doc?.head || doc.getElementById("st-motion")) return;
  const el = doc.createElement("style");
  el.id = "st-motion";
  el.textContent = CSS;
  doc.head.appendChild(el);
}
