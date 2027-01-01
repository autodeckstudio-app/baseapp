// The small movements that answer a touch: a price that rolls, a word that changes, a ring that closes into a tick,
// rows that arrive one after another, an item that travels to the bag. The browser runs all of it (rules in stage-motion).
import { createContext, createElement, useContext, useState, type ReactNode } from "react";
import { ActivityIndicator, Platform, Text, View, type TextStyle, type ViewStyle } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import { installStageMotion } from "./stage-motion";

installStageMotion();
const web = Platform.OS === "web";
/** Marks a piece to move. */
/** Marks a part for the finger movements in @autodeck/ui/web (touch.ts): what each part means is written there. */
export const mark = (part: "page" | "pull" | "tabs" | "close" | "swipe", name = "1"): object => (web ? { dataSet: { [part]: name } } : {});
/** The top and the panes of a page move on their own when it comes and goes (lib/page-move.ts). `more` keeps another mark on the same piece. */
export const part = (name: "head" | "floor", more: object = {}): object => (web ? { dataSet: { ...(more as { dataSet?: object }).dataSet, part: name } } : {});
/** The chosen tab. React Native Web drops accessibilityState, so without this neither a screen reader nor a side swipe can tell. */
export const here = (on: boolean): object => (web && on ? { "aria-current": "true" } : {});
export const mv = (move: string, more?: Record<string, string>): object => (web ? { dataSet: { mv: move, ...more } } : {});

/** True while a page is open for the first time. Coming back to it, everything is already in its place. */
export const FreshPage = createContext(false);
/** Row by row, under half a second for the whole list. Two rows need no order. */
export function useRows(count: number): (i: number) => { move: object; wait: ViewStyle } {
  const fresh = useContext(FreshPage);
  return (i) => (web && fresh && count > 2 ? { move: mv("row"), wait: { animationDelay: `${Math.min(i, 6) * 45}ms` } as ViewStyle } : { move: {}, wait: {} });
}

const DIGITS = "0123456789";
/** A price. When it changes, each figure rolls to the new one. The real words stay underneath for screen readers. */
export function Rolling({ text, style }: { text: string; style: TextStyle & { lineHeight: number } }) {
  const [size, setSize] = useState({ now: text, was: text });
  if (size.now !== text) setSize({ now: text, was: size.now });
  const real = <Text accessibilityLiveRegion="polite" numberOfLines={1} style={[style, web && /\d/.test(text) ? { color: "transparent" } : null]}>{text}</Text>;
  if (!web || !/\d/.test(text)) return real;
  const h = style.lineHeight, chars = [...text], had = /\d/.test(size.was) ? [...size.was].length : chars.length;
  return <View>{real}
    <View aria-hidden pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, height: h, flexDirection: "row" }}>
      {chars.map((c, i) => {
        // Counted from the right, so the last figures stay themselves when the price gets longer.
        const key = chars.length - i, at = DIGITS.indexOf(c), extra = key > had ? " mv-new" : "";
        if (at < 0) return createElement("span", { key: `s${key}`, className: `mv-sign${extra}`, "data-c": c });
        return createElement("span", { key: `d${key}`, className: `mv-reel${extra}`, style: { height: h } }, createElement("i", { style: { transform: `translateY(${-at * 10}%)` }, "data-c": [...DIGITS].join("\n") }));
      }).map((el) => <Text key={el.key} style={[style, { fontVariant: ["tabular-nums"] }]}>{el}</Text>)}
    </View>
  </View>;
}

/** The words on a button. New words come up as the old ones leave. */
export function SwapWords({ text, style, before }: { text: string; style: TextStyle; before?: ReactNode }) {
  const [pair, setPair] = useState({ now: text, was: "" });
  if (pair.now !== text) setPair({ now: text, was: pair.now });
  return <View key={text} {...(pair.was ? mv("swap") : {})} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>{before}<Text numberOfLines={1} style={style}>{text}</Text></View>;
}

/** Turning while we work; closed with a tick when it is done. */
export function Ring({ done = false, color = stage.onNight, size = 18 }: { done?: boolean; color?: string; size?: number }) {
  if (!web) return done ? <Text style={{ color, fontSize: size - 2, lineHeight: size }}>{"\u2713"}</Text> : <ActivityIndicator size="small" color={color} />;
  return createElement("svg", { "aria-hidden": true, className: done ? "mv-done" : "mv-busy", width: size, height: size, viewBox: "0 0 20 20", fill: "none", stroke: color, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", style: { display: "block", flexShrink: 0 } },
    createElement("circle", { cx: 10, cy: 10, r: 9 }), done ? createElement("path", { d: "M6 10.3l2.800 2.800L14 7.600" }) : null);
}

type Box = { left: number; top: number; width: number; height: number };
type El = { getBoundingClientRect(): Box; appendChild(e: El): void; remove(): void; className: string; animate?: (frames: object[], o: object) => unknown };
type Page = { document?: { querySelectorAll(q: string): ArrayLike<El>; createElement(t: string): El; body: El }; matchMedia?: (q: string) => { matches: boolean }; setTimeout: (f: () => void, ms: number) => unknown; innerHeight?: number };
/** Something small goes from the button to the bag on a curve. Without a bag in sight, nothing flies. */
export function travel(fromId: string, toId: string): void {
  const page = globalThis as unknown as Page, doc = page.document;
  if (!web || !doc?.body || page.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const spot = (id: string) => Array.from(doc.querySelectorAll(`[data-testid="${id}"]`)).map((e) => e.getBoundingClientRect()).find((b) => b.width > 0 && b.top + b.height > 0 && b.top < (page.innerHeight ?? 0));
  const a = spot(fromId), b = spot(toId), across = doc.createElement("div"), down = doc.createElement("div");
  if (!a || !b || !across.animate || !down.animate) return;
  const mid = (r: Box): [number, number] => [r.left + r.width / 2, r.top + r.height / 2], [x0, y0] = mid(a), [x1, y1] = mid(b), time = { duration: 380, fill: "both" };
  across.className = "mv-across"; down.className = "mv-down"; across.appendChild(down); doc.body.appendChild(across);
  // Two straight movements at different speeds make the curve.
  across.animate([{ transform: `translateX(${x0}px)`, easing: "cubic-bezier(.6,0,.9,.6)" }, { transform: `translateX(${x1}px)` }], time);
  down.animate([{ transform: `translateY(${y0}px)`, easing: "cubic-bezier(.1,.4,.4,1)" }, { transform: `translateY(${y1}px) scale(.6)` }], time);
  page.setTimeout(() => across.remove(), 400);
}
