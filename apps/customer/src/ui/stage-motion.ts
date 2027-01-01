// Movement for the studio scenes (st-) and for what answers a touch (mv, used by touches.tsx). The browser runs all of it (transform and opacity; the search bar also opens by clip-path), so it stays smooth on slow phones.
// A phone set to less motion gets the same scenes standing still, with the lights on.
import { Platform } from "react-native";
import { stage } from "@autodeck/ui/tokens";

const CSS = `
.st-off{opacity:0}
.st-tags>*{opacity:1;transition:opacity .3s}
.st-tags.st-wait>*{opacity:0}
.st-fill{transform-origin:0 50%}
.mv-reel{display:inline-block;overflow:hidden;vertical-align:top}
.mv-reel>i{display:block;font-style:normal;white-space:pre;text-align:center}
.mv-reel>i:before,.mv-sign:before{content:attr(data-c)}
.mv-across,.mv-down{position:fixed;left:0;top:0;pointer-events:none;z-index:9}.mv-down{position:absolute}
.mv-down:before{content:"";display:block;width:14px;height:14px;margin:-7px;border-radius:50%;background:${stage.ember}}
.mv-busy>circle{stroke-dasharray:15 42}
@media (prefers-reduced-motion:no-preference){
.ad-part{transition:transform .19s cubic-bezier(.18,.8,.28,1)}
[role="button"]:focus-visible .ad-part{transform:translateY(-3px) rotate(-4deg)}
@media (hover:hover){[role="button"]:hover .ad-part{transform:translateY(-3px) rotate(-4deg)}}
[role="button"]:active .ad-part{transform:scale(.92) rotate(5deg);transition-duration:.08s}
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
.mv-reel>i{transition:transform .32s cubic-bezier(.22,1,.36,1)}
.mv-new{display:inline-block;animation:mv-up .28s cubic-bezier(.22,1,.36,1) backwards}
.mv-busy{animation:mv-turn .7s linear infinite}
.mv-done>circle{stroke-dasharray:57;transform:rotate(-90deg);transform-origin:50% 50%;animation:mv-ring .28s ease-out backwards}
.mv-done>path{stroke-dasharray:14 18;animation:mv-tick .18s .22s ease-out backwards}
[data-mv="fade"]{transition:opacity .18s,transform .2s cubic-bezier(.22,1,.36,1)}
/* Only the content moves. The dark header, scroll container and bottom bar stay put. */
[data-page="tab"] [data-mv="page"]{animation:mv-tab .12s ease-out backwards}
[data-page="enter"] [data-mv="page"]{animation:mv-in .18s cubic-bezier(.22,1,.36,1) backwards}
[data-page="resume"] [data-mv="page"]{animation:mv-back .14s ease-out backwards}
[data-mv="row"]{animation:mv-up .28s cubic-bezier(.22,1,.36,1) backwards}
[data-mv="swap"]{animation:mv-up .24s cubic-bezier(.22,1,.36,1) backwards}
[data-mv="bag"]{transform-origin:50% 100%;animation:mv-land .24s .34s ease-out}
[data-mv="mark"]{animation:mv-up .18s .34s ease-out backwards}
[data-mv="open"]{animation:mv-open .28s .06s cubic-bezier(.22,1,.36,1) backwards}
[data-mv="open"][data-close]{animation:mv-shut .22s ease-in forwards}
@supports (animation-timeline:scroll()){.st-far{animation:st-far linear both;animation-timeline:scroll(nearest);animation-range:0 560px}}
}
@keyframes mv-tab{from{opacity:.72}to{opacity:1}}
@keyframes mv-in{from{opacity:.75;transform:translateX(10px)}to{opacity:1;transform:none}}
@keyframes mv-back{from{opacity:.82;transform:translateX(-6px)}to{opacity:1;transform:none}}
@keyframes mv-turn{to{transform:rotate(360deg)}}
@keyframes mv-ring{from{stroke-dashoffset:42}to{stroke-dashoffset:0}}
@keyframes mv-tick{from{stroke-dashoffset:16}to{stroke-dashoffset:0}}
@keyframes mv-up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes mv-land{40%{transform:scale(1.14,.84)}100%{transform:none}}
@keyframes mv-open{from{clip-path:inset(0 0 0 calc(100% - 46px) round 23px)}to{clip-path:inset(0 0 0 0 round 23px)}}
@keyframes mv-shut{to{clip-path:inset(0 0 0 calc(100% - 46px) round 23px);opacity:.4}}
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
