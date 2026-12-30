// The scene of a visit: the car waiting in the dark, the light moving along it as the work goes on,
// the orange cover to pull when it is ready, and the car in full light after that.
import { createElement, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { Platform, Text, View } from "react-native";
import type { CarLook } from "@autodeck/core";
import { stage, stageArt } from "@autodeck/ui/tokens";
import { carShot, coverStrip, coveredCar } from "../lib/car-shots";
import { useReduceMotion } from "../lib/reduce-motion";
import { VISIT_STEPS, type VisitPicture } from "../lib/visit-stage";
import { CutCarImage, CutFloor, CutScene, useCut, type CarCut } from "./car-cut";
import { CarCovered, CarInDark } from "./CarStage";
import { Tube } from "./floor";
import { Layer, Scene, ScenePhoto, StageWords, type StageAction } from "./stage";

const web = Platform.OS === "web";
const tallest = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", objectPosition: "50% 0" } as const;
const wide = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" } as const;

/** The dark car with its lit self revealed from the front as far as the work has reached. */
function LitSide({ look, cut, reached }: { look: CarLook; cut?: CarCut | null | undefined; reached: number }) {
  const [here, setHere] = useState(0), real = useCut(cut);
  if (!web) return null;
  const at = Math.round(reached * 100), edge = `linear-gradient(90deg,black ${at - 8}%,transparent ${at + 8}%)`;
  const img = (src: string, more: object) => createElement("img", { key: src, src, alt: "", "aria-hidden": true, decoding: "async", draggable: false, onLoad: () => setHere((n) => n + 1), style: { ...tallest, ...more } });
  const beam = at > 0 && at < 100 ? <Layer style={{ inset: `0 auto 34% ${at}%`, width: 2, background: stageArt.beam, boxShadow: stageArt.beamGlow }} /> : null;
  if (real.src || real.waiting) return <>
    <CutFloor />
    {real.src ? <><CutCarImage src={real.src} dim onHere={() => setHere(2)} motion={here ? undefined : "st-off"} /><CutCarImage src={real.src} motion={here ? "st-strike" : "st-off"} mask={at >= 100 ? undefined : edge} />{here ? beam : null}</> : null}
  </>;
  return <>
    {img(carShot(look, "side-dark"), {})}
    {createElement("div", { className: here < 2 ? "st-off" : "st-strike", style: { position: "absolute", inset: 0 } },
      img(carShot(look, "side"), at >= 100 ? {} : { maskImage: edge, WebkitMaskImage: edge }),
      beam)}
    <Layer style={{ top: "45%", background: stageArt.sideFade }} />
  </>;
}

function LitCar({ look, cut }: { look: CarLook; cut?: CarCut | null | undefined }) {
  const real = useCut(cut);
  return real.src || real.waiting ? <CutScene src={real.src} /> : <ScenePhoto src={carShot(look, "hero")} position="50% 50%" />;
}

const COLS = 7, ROWS = 3, FRAMES = COLS * ROWS;
export type CoverHandle = { pull: () => void };

/** Drag the cover, or press the button: it comes off and the car stands in full light.
 *  With a real photo there is no cover to match its outline, so the same pull turns the studio light up on it. */
export function CoverPull({ look, cut, onOff, handle }: { look: CarLook; cut?: CarCut | null | undefined; onOff: () => void; handle: Ref<CoverHandle> }) {
  const canvas = useRef<HTMLCanvasElement | null>(null), strip = useRef<HTMLImageElement | null>(null);
  const [ready, setReady] = useState(false), [off, setOff] = useState(false);
  const still = useReduceMotion(), real = useCut(cut);
  const light = useRef<HTMLDivElement | null>(null), photo = !!real.src || real.waiting;
  const at = useRef(0), busy = useRef(false), frame = useRef(0);
  const draw = (p: number) => {
    at.current = p;
    if (light.current) { light.current.style.opacity = String(p); return; }
    const c = canvas.current?.getContext("2d"), s = strip.current;
    if (!c || !s) return;
    const w = s.naturalWidth / COLS, h = s.naturalHeight / ROWS, q = Math.min(FRAMES - 1.001, p * (FRAMES - 1)), i = Math.floor(q);
    const put = (n: number, alpha: number) => { c.globalAlpha = alpha; c.drawImage(s, (n % COLS) * w, Math.floor(n / COLS) * h, w, h, 0, 0, c.canvas.width, c.canvas.height); };
    c.clearRect(0, 0, c.canvas.width, c.canvas.height); put(i, 1); put(i + 1, q - i); c.globalAlpha = 1;
  };
  const run = (to: number, ms: number, done?: () => void) => {
    const from = at.current, t0 = performance.now();
    const tick = (t: number) => { const p = Math.min(1, (t - t0) / ms); draw(from + (to - from) * p); if (p < 1) frame.current = requestAnimationFrame(tick); else done?.(); };
    cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(tick);
  };
  const pull = () => {
    if (busy.current) return;
    busy.current = true;
    const end = () => { setOff(true); onOff(); };
    if (still || !(strip.current || light.current)) end(); else run(1, 1500 * (1 - at.current) + 200, end);
  };
  useImperativeHandle(handle, () => ({ pull }));
  useEffect(() => {
    if (photo || !web || typeof Image === "undefined") return;
    const s = new Image(); let alive = true;
    // The cover is see-through around the car, so it may only show once the car under it has arrived too.
    const lit = new Image(); let left = 2;
    const one = () => { if (alive && --left === 0) { strip.current = s; draw(0); setReady(true); } };
    s.onload = one; lit.onload = one;
    s.src = coverStrip(look); lit.src = carShot(look, "hero");
    return () => { alive = false; cancelAnimationFrame(frame.current); };
  }, [look, photo]);
  if (!web) return null;
  const drag = useDrag((far) => { if (!busy.current) { draw(Math.min(0.95, far / 330)); if (at.current > 0.45) pull(); } }, () => { if (!busy.current) run(0, 260); });
  if (photo) return <>
    <CutScene src={real.src} dim />
    {createElement("div", { ref: light, style: { position: "absolute", inset: 0, opacity: 0 } }, real.src ? <CutCarImage src={real.src} /> : null)}
    {createElement("div", { ...drag, style: { position: "absolute", inset: 0, touchAction: "pan-y", cursor: off ? "default" : "grab" } })}
  </>;
  return <>
    <ScenePhoto src={coveredCar(look)} position="50% 50%" />
    {ready ? createElement("img", { src: carShot(look, "hero"), alt: "", "aria-hidden": true, draggable: false, style: wide }) : null}
    {createElement("canvas", { ref: canvas, width: 720, height: 960, ...drag, className: ready ? undefined : "st-off", style: { ...wide, pointerEvents: "auto", touchAction: "pan-y", cursor: off ? "default" : "grab" } })}
    {off ? createElement("img", { src: carShot(look, "hero"), alt: "", "aria-hidden": true, className: "st-rise", style: wide }) : null}
  </>;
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
  /** 0 to 1, see lightReached. */ reached?: number; /** 0 to 3 while the car is in the studio. */ step?: number | undefined; big?: boolean; /** Booked a moment ago. */ done?: boolean; /** The cover, when this page is where it comes off. */ cover?: ReactNode; children?: ReactNode; testID?: string;
}) {
  const tall = picture === "covered" || picture === "lit" || picture === "live";
  const back = picture === "live" ? <LitSide look={look} cut={cut} reached={reached} />
    : picture === "covered" ? cover ?? <CarCovered look={look} cut={cut} />
      : picture === "lit" ? <LitCar look={look} cut={cut} /> : <CarInDark look={look} cut={cut} />;
  return <Scene testID={testID ?? "visit-scene"} kind={tall ? "show" : "low"} gutter={gutter} bar={bar} back={back}>
    <StageWords title={title} sub={sub} main={main} other={other} big={!!big} done={!!done}>
      {picture === "live" && step !== undefined ? <View accessible accessibilityRole="progressbar" accessibilityLabel={`Step ${Math.max(step + 1, 0)} of ${VISIT_STEPS.length}, ${VISIT_STEPS[step] ?? "Not here yet"}`} style={{ marginTop: 16 }}>
        <Tube value={reached} onNight />
        <VisitSteps step={step} />
      </View> : null}
      {children}
    </StageWords>
  </Scene>;
}
