// The quiet movement on Home: light passing over the Club card and the service tiles, and objects that float a little.
// CSS on the web only, and only transform and opacity, so mid-range phones stay smooth. The browser stops it while the
// section is off screen (content-visibility). A phone set to less motion, and native, get the same design standing still.
import { createElement } from "react";
import { Platform } from "react-native";

const web = Platform.OS === "web";
const CSS = `@media (prefers-reduced-motion: no-preference){
[data-hm="float"]{animation:hm-float 6s ease-in-out infinite alternate}
[data-hm="card"]{animation:hm-card 7s ease-in-out infinite alternate}
[data-hm="glow"]{animation:hm-glow 8s ease-in-out infinite alternate}
[data-hm="light"]{animation:hm-light 7s ease-in-out infinite}
[data-hm="tilelight"]{animation:hm-light 9s ease-in-out infinite}
@supports (animation-timeline: view()){[data-hm-in]{animation:hm-in linear both;animation-timeline:view();animation-range:entry 0% entry 90%}}
}
@keyframes hm-float{from{transform:translateY(2px) rotate(-3deg)}to{transform:translateY(-3px) rotate(4deg)}}
@keyframes hm-card{from{transform:perspective(600px) rotateY(-14deg) rotateX(6deg) translateY(4px)}to{transform:perspective(600px) rotateY(12deg) rotateX(-4deg) translateY(-5px)}}
@keyframes hm-glow{from{transform:translate(-18%,8%) scale(.9);opacity:.55}to{transform:translate(12%,-8%) scale(1.15);opacity:1}}
@keyframes hm-light{0%,55%{transform:translateX(-160%) skewX(-18deg)}85%,100%{transform:translateX(420%) skewX(-18deg)}}
@keyframes hm-in{from{transform:translateY(18px) scale(.96)}to{transform:none}}`;

export type HomeMotionPart = "float" | "card" | "glow" | "light" | "tilelight";
/** Marks a layer to move. */
export const moves = (part: HomeMotionPart, moving: boolean): object => (web && moving ? { dataSet: { hm: part } } : {});
/** Neighbours start one after another, so the light travels along the row. Goes in the layer's style. */
export const startAfter = (seconds: number): object => (web && seconds ? { animationDelay: `${seconds}s` } : {});
export const rises = (moving: boolean): object => (web && moving ? { dataSet: { hmIn: "1" } } : {});
export function HomeMotionStyle({ moving }: { moving: boolean }) { return web && moving ? createElement("style", null, CSS) : null; }
