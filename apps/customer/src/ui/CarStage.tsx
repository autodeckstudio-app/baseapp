// The customer's own car in the studio, in its own colour. The first time it opens in a session the car drives in dark,
// then the lights strike and it stays lit. After that it is simply there. Both pictures must have arrived before anything moves.
import { createElement, useEffect, useState, type ReactNode } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { shapeOfLook, type CarLook } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import { carShot, coveredCar } from "../lib/car-shots";
import { installStageMotion } from "./stage-motion";
import { ScenePhoto } from "./stage";
import { CAR_PARTS } from "../lib/car-parts";

installStageMotion();
const web = Platform.OS === "web";
let arrived = false;
const cover = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" } as const;

export function CarStage({ look, covered = false, onLit }: { look: CarLook; covered?: boolean; onLit?: () => void }) {
  const [here, setHere] = useState<Record<string, boolean>>({});
  const [first] = useState(() => !arrived);
  const dark = carShot(look, "hero-dark"), lit = carShot(look, "hero");
  const ready = !!here[lit] && (!first || !!here[dark]);
  useEffect(() => {
    if (!ready || covered) return;
    arrived = true;
    const t = setTimeout(() => onLit?.(), first ? 2000 : 0);
    return () => clearTimeout(t);
  }, [ready, covered]);
  if (!web) return null;
  if (covered) return <ScenePhoto src={coveredCar(look)} position="50% 50%" />;
  const shot = (src: string, motion: string | undefined) => createElement("img", { key: src, src, alt: "", "aria-hidden": true, decoding: "async", draggable: false, fetchPriority: "high", onLoad: () => setHere((h) => ({ ...h, [src]: true })), className: ready ? motion : "st-off", style: cover });
  return <>{first ? shot(dark, "st-drive") : null}{shot(lit, first ? "st-strike st-late" : undefined)}</>;
}

const TAGS = [
  { key: "cabin", name: "Cabin", stem: 46, down: false, category: "detailing" },
  { key: "glass", name: "Glass", stem: 74, down: false, category: "modifications" },
  { key: "engine", name: "Engine", stem: 58, down: false, category: "garage" },
  { key: "paint", name: "Paint", stem: 62, down: true, category: "paint" },
  { key: "wheels", name: "Wheels", stem: 34, down: true, category: "garage" },
] as const;

/** A name never climbs into the bar at the top of the page, which ends about 60 px down on the smallest phone. */
const stemOf = (t: (typeof TAGS)[number], top: number) => (t.down ? t.stem : Math.max(12, Math.min(t.stem, Math.round(top * 4.8) - 88)));

/** Parts of the car to press: each opens the care for that part. */
export function CarTags({ look, on, onPart }: { look: CarLook; on: boolean; onPart: (category: string) => void }) {
  const box = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
  const at = CAR_PARTS[shapeOfLook(look)];
  const rows: ReactNode = TAGS.map((t) => { const [left, top] = at[t.key], stem = stemOf(t, top); return <View key={t.key} pointerEvents="box-none" style={{ position: "absolute", left: `${left}%`, top: `${top}%`, width: 0, height: 0 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${t.name}, see its care`} onPress={() => onPart(t.category)} style={{ position: "absolute", left: -36, width: 72, height: 44 + stem, ...(t.down ? { top: -14 } : { bottom: -14 }) }}>
      <View style={{ position: "absolute", left: 32.5, width: 7, height: 7, borderRadius: 4, backgroundColor: stage.onNight, ...(t.down ? { top: 10.5 } : { bottom: 10.5 }), ...(web ? ({ boxShadow: "0 0 0 5px rgba(255,255,255,.19)" } as object) : {}) }} />
      <View style={{ position: "absolute", left: 35.5, width: 1, height: stem - 8, backgroundColor: "rgba(255,255,255,.65)", ...(t.down ? { top: 22 } : { bottom: 22 }) }} />
      <View style={{ position: "absolute", left: 0, right: 0, alignItems: "center", ...(t.down ? { bottom: 0 } : { top: 0 }) }}>
        <View style={{ height: 28, paddingHorizontal: 10, borderRadius: 14, justifyContent: "center", backgroundColor: "rgba(12,13,15,.85)", borderWidth: 1, borderColor: "rgba(255,255,255,.24)" }}><Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: stage.onNight }}>{t.name}</Text></View>
      </View>
    </Pressable>
  </View>; });
  return web ? createElement("div", { className: `st-tags${on ? "" : " st-wait"}`, style: { ...box, pointerEvents: "none" } }, rows) : <View pointerEvents="box-none" style={box}>{on ? rows : null}</View>;
}
