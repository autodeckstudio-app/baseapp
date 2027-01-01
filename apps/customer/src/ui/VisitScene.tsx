// The scene of a visit: the car drives into the bay, the light moves along it as the work goes on,
// and when it is ready the studio light comes up on it.
import { createElement, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { Platform, Text, View } from "react-native";
import type { CarLook } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import { useReduceMotion } from "../lib/reduce-motion";
import { VISIT_STEPS, type VisitPicture } from "../lib/visit-stage";
import { sweepCar } from "../lib/world-state";
import { useWorldCar, type CarCut } from "./car-cut";
import { Tube } from "./floor";
import { useWorld } from "./use-world";
import { Scene, StageCard, StageWords, type StageAction } from "./stage";

const web = Platform.OS === "web";
/** The light the ready car waits in. */
const WAITING = 0.3;
export type LightHandle = { up: () => void };

/** Ready: drag anywhere, or press the button, and the studio light comes up on the car. */
export function LightUp({ onLit, handle }: { onLit: () => void; handle: Ref<LightHandle> }) {
  const [level, setLevel] = useState(WAITING), busy = useRef(false), still = useReduceMotion();
  useWorld({ light: level }, 2);
  const up = () => { if (busy.current) return; busy.current = true; setLevel(1); sweepCar(); if (still) onLit(); else setTimeout(onLit, 900); };
  useImperativeHandle(handle, () => ({ up }));
  const drag = useDrag((far) => { if (busy.current) return; const p = Math.round(Math.min(1, far / 330) * 10) / 10; if (p > 0.45) up(); else setLevel(WAITING + p * (1 - WAITING)); }, () => { if (!busy.current) setLevel(WAITING); });
  return web ? createElement("div", { ...drag, "data-testid": "light-up", style: { position: "absolute", inset: 0, touchAction: "pan-y", cursor: "grab" } }) : null;
}
type P = { clientX: number; clientY: number; pointerId: number; currentTarget: Element };
function useDrag(move: (far: number) => void, end: () => void) {
  const from = useRef<{ x: number; y: number } | null>(null);
  const stop = () => { if (from.current) { from.current = null; end(); } };
  return {
    onPointerDown: (e: P) => { from.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture?.(e.pointerId); },
    onPointerMove: (e: P) => { if (from.current) move(Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y)); },
    onPointerUp: stop, onPointerCancel: stop,
  };
}

/** Four short step names under the light; the one it is on reads bright. */
function VisitSteps({ step }: { step: number }) {
  return <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
    {VISIT_STEPS.map((s, i) => <Text key={s} style={{ fontSize: 14, fontWeight: i === step ? "700" : "500", color: i === step ? stage.onNight : stage.dimOnNight }}>{s}</Text>)}
  </View>;
}

export function VisitScene({ picture, look, cut, gutter, bar, title, sub, main, other, reached = 0, step, big, done, cover, children, testID }: {
  picture: VisitPicture; look: CarLook; /** A real photo of it, see carCut. */ cut?: CarCut | null | undefined; gutter: number; bar?: ReactNode; title: string; sub?: string | null | undefined; main?: StageAction | null | undefined; other?: StageAction | null | undefined;
  /** 0 to 1, see lightReached. */ reached?: number; /** 0 to 3 while the car is in the studio. */ step?: number | undefined; big?: boolean; /** Booked a moment ago. */ done?: boolean; /** LightUp, when this page is where the light comes up. */ cover?: ReactNode; children?: ReactNode; testID?: string;
}) {
  // A visit just booked drives in straight away; the day before, the car waits on the stage.
  const inBay = picture === "live" || (picture === "booked" && !!done);
  useWorld({ spot: inBay ? "bay" : "home", park: inBay ? "bay" : "stage", dim: 0, reached: picture === "live" ? reached : 0, light: picture === "covered" ? WAITING : picture === "lit" || inBay ? 1 : 0.55 });
  useWorldCar(look, cut);
  const live = picture === "live" && step !== undefined;
  const card = main || other || live || children ? <StageCard sub={sub} main={main} other={other}>
      {live ? <View accessible accessibilityRole="progressbar" accessibilityLabel={`Step ${Math.max(step + 1, 0)} of ${VISIT_STEPS.length}, ${VISIT_STEPS[step] ?? "Not here yet"}`}>
        <Tube value={reached} onNight />
        <VisitSteps step={step} />
      </View> : null}
      {children}
    </StageCard> : null;
  return <Scene testID={testID ?? "visit-scene"} kind="show" gutter={gutter} bar={bar} over={cover} card={card}>
    <StageWords title={title} sub={card ? null : sub} big={!!big} done={!!done} />
  </Scene>;
}
