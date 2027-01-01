// "See what protection does": one bonnet in the customer's colour, half bare and half protected. A tap pours water
// or throws stones on both halves alike. Without a drawing surface (old phone, native app) the words stay.
import { createElement, useEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import type { CarPaint } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import { useReduceMotion } from "../../lib/reduce-motion";
import { StageIcon } from "../stage";
import { startPaintDemo, type DemoMode, type PaintDemoHandle } from "./paint-demo-engine";

const WORDS: Record<DemoMode, { tab: string; half: string; act: string; before: string; after: string }> = {
  water: { tab: "Water", half: "With coating", act: "Pour water", before: "Same water on both sides.", after: "Bare paint holds water until it dries into marks. Coating lets most of it roll off." },
  stones: { tab: "Stones", half: "With film", act: "Throw stones", before: "Same stones on both sides.", after: "Bare paint chips. Film absorbs small stones, though a hard hit can still cut it." },
};

/** `only` fixes the demo to one kind of protection, on that protection's own page. */
export function PaintDemo({ paint, only, onSee }: { paint: CarPaint; only?: DemoMode; onSee?: () => void }) {
  const [mode, setMode] = useState<DemoMode>(only ?? "water"), [played, setPlayed] = useState(false), [still, setStill] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null), demo = useRef<PaintDemoHandle | null>(null), calm = useReduceMotion();
  const now = useRef({ paint, mode });
  now.current = { paint, mode };
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    // Nothing is built until the demo is close to the screen, so the page above it opens as fast as without it.
    const near = new IntersectionObserver((seen) => {
      if (!seen.some((x) => x.isIntersecting)) return;
      near.disconnect();
      demo.current = startPaintDemo(el, { ...now.current, calm, onPlayed: () => setPlayed(true) });
      if (!demo.current) setStill(true);
    }, { rootMargin: "160px" });
    near.observe(el);
    return () => { near.disconnect(); demo.current?.stop(); demo.current = null; };
    // One drawing surface for the life of the page; colour and mode are passed to it below.
  }, [calm]);
  useEffect(() => { demo.current?.setPaint(paint); }, [paint]);
  const w = WORDS[mode], change = (m: DemoMode) => { setMode(m); setPlayed(false); demo.current?.setMode(m); };
  return <View testID="paint-demo" style={{ borderRadius: 16, overflow: "hidden", backgroundColor: stage.night }}>
    {Platform.OS === "web" && !still ? <View style={{ height: 172 }}>
      {createElement("canvas", { key: String(calm), ref: canvas, role: "img", "aria-label": `${WORDS[mode].before} Left is bare paint, right is ${w.half.toLowerCase()}`, style: { display: "block", width: "100%", height: 172, cursor: "pointer", touchAction: "manipulation" } })}
      <View pointerEvents="none" style={{ position: "absolute", top: 10, left: 0, right: 0, flexDirection: "row" }}>{["Bare paint", w.half].map((x) => <Text key={x} style={{ flex: 1, textAlign: "center", fontSize: 12, lineHeight: 16, fontWeight: "500", color: stage.onPicture, textShadowColor: stage.deep, textShadowRadius: 6 }}>{x}</Text>)}</View>
    </View> : null}
    <View style={{ padding: 16, paddingBottom: 8, gap: 8 }}>
      {only ? null : <View accessibilityRole="tablist" accessibilityLabel="What to try" style={{ flexDirection: "row", borderRadius: 22, padding: 4, backgroundColor: stage.chip }}>{(["water", "stones"] as const).map((m) => {
        const on = m === mode;
        return <Pressable key={m} accessibilityRole="tab" accessibilityLabel={WORDS[m].tab} accessibilityState={{ selected: on }} onPress={() => change(m)} hitSlop={{ top: 4, bottom: 4 }} style={{ flex: 1, height: 40, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: on ? stage.onNight : "transparent" }}><Text style={{ fontSize: 14, fontWeight: on ? "600" : "500", color: on ? stage.night : stage.onNight }}>{WORDS[m].tab}</Text></Pressable>;
      })}</View>}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginRight: still || Platform.OS !== "web" ? 0 : -4 }}>
        <Text accessibilityLiveRegion="polite" style={{ flex: 1, marginRight: 8, minHeight: 40, fontSize: 14, lineHeight: 20, color: stage.softOnNight }}>{played || still || Platform.OS !== "web" ? w.after : w.before}</Text>
        {still || Platform.OS !== "web" ? null : <StageIcon icon="refresh" label={w.act} onPress={() => demo.current?.play()} />}
        {onSee ? <StageIcon icon="proceed" label="See protection" onPress={onSee} /> : null}
      </View>
    </View>
  </View>;
}
