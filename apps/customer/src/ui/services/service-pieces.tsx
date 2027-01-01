import { GarageArt } from "../GarageArt";
// The few pieces every Services page is made of: the scene with its area names, the pick card, a product row's small
// picture, the switch for an extra and the three steps.
import { createElement, useEffect, useState, type ReactNode } from "react";
import { Image, Platform, Pressable, ScrollView, Text, View, type ViewStyle } from "react-native";
import type { CarLook, CarPaint } from "@autodeck/core";
import { PAINT_HEX } from "@autodeck/core";
import { stage, stageArt } from "@autodeck/ui/tokens";
import { workShot } from "../../lib/car-shots";
import { choiceMedia } from "../../lib/choice-media";
import type { ScenePicture } from "../../lib/services-area";
import { FloatingObject, type FloatingObjectName } from "../FloatingObject";
import { NavIcon } from "../NavIcon";
import type { DockAction } from "../Dock";
import { panelBox, type Material } from "../floor";
import { here, mark } from "../touches";
import { Scene, StagePill, StageWords } from "../stage";

const web = Platform.OS === "web";
const css = (o: object): ViewStyle => (web ? (o as ViewStyle) : {});

/** The scene's picture. A new one fades in over the last, once it has arrived. */
function ScenePictures({ src }: { src: string }) {
  const [stack, setStack] = useState([src]), [shown, setShown] = useState<string | null>(null);
  useEffect(() => setStack((old) => (old[old.length - 1] === src ? old : [...old.slice(-1), src])), [src]);
  if (!web) return null;
  return <>{stack.map((s, i) => createElement("img", { key: s, src: s, alt: "", "aria-hidden": true, decoding: "async", draggable: false, onLoad: () => setShown(s), className: i === stack.length - 1 ? (shown === s ? "st-rise" : "st-off") : undefined, style: { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 0" } }))}</>;
}

export function WorkScene({ picture, look, waiting = false, title, sub, gutter, bar, children, testID, onSide }: { onSide?: ((step: 1 | -1) => void) | undefined; picture: ScenePicture; look: CarLook; /** The car is not known yet: the empty studio, never another car. */ waiting?: boolean; title: string; sub?: string | null; gutter: number; bar: ReactNode; children?: ReactNode; testID?: string }) {
  return <Scene testID={testID ?? "work-scene"} kind="low" gutter={gutter} bar={bar} onSide={onSide} back={waiting ? null : <ScenePictures src={workShot(look, picture)} />}>
    <StageWords title={title} sub={sub}>{children}</StageWords>
  </Scene>;
}

/** The five areas on the scene's lower edge. The open one is lit. */
export function AreaTabs<K extends string>({ areas, value, onChange }: { areas: ReadonlyArray<{ key: K; name: string }>; value: K; onChange: (k: K) => void }) {
  return <View {...mark("tabs")} accessibilityRole="tablist" accessibilityLabel="Kind of work" style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8, marginBottom: -8 }}>
    {areas.map((a) => {
      const on = a.key === value;
      return <Pressable key={a.key} {...here(on)} accessibilityRole="tab" accessibilityLabel={a.name} accessibilityState={{ selected: on }} hitSlop={{ left: 5, right: 5 }} onPress={() => onChange(a.key)} style={{ minHeight: 44, justifyContent: "center" }}>
        <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: on ? "600" : "500", color: on ? stage.onNight : stage.softOnNight }}>{a.name}</Text>
        {on ? <View style={{ position: "absolute", left: 0, right: 0, bottom: 6, height: 3, borderRadius: 2, backgroundColor: stage.ember, ...css({ boxShadow: `0 0 10px 3px ${stage.ember}` }) }} /> : null}
      </Pressable>;
    })}
  </View>;
}

/** Ten paints; a tap repaints the car above. */
export function PaintDots({ value, onChange }: { value: CarPaint; onChange: (p: CarPaint) => void }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel="Try a colour" style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4, marginBottom: -8, marginHorizontal: -8 }}>
    {(Object.keys(PAINT_HEX) as CarPaint[]).map((p) => <Pressable key={p} accessibilityRole="radio" accessibilityLabel={p} aria-checked={p === value} accessibilityState={{ checked: p === value }} onPress={() => onChange(p)} style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: p === value ? stage.ember : "transparent", alignItems: "center", justifyContent: "center" }}><View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: PAINT_HEX[p], borderWidth: 1, borderColor: stage.chipEdge }} /></View>
    </Pressable>)}
  </View>;
}

/** The one we would choose, on the material it is about. */
export function PickCard({ material, object, kicker, name, line, price, note, action, onPress, testID }: { material: Material; object: FloatingObjectName; kicker?: string | null; name: string; line: string; price: string | null; note?: string | null; action: string; onPress: () => void; testID?: string }) {
  return <View testID={testID} style={{ borderRadius: 18, overflow: "hidden", minHeight: 124, padding: 16, paddingBottom: 8, backgroundColor: stage.night, ...css({ background: stageArt[material], boxShadow: stageArt.tileEdge }) }}>
    <View pointerEvents="none" style={{ position: "absolute", right: 8, top: 8, width: 80 }}><GarageArt material={material} object={object} size={64} /></View>
    <View style={{ paddingRight: 80 }}>
      {kicker ? <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: stage.softOnNight }}>{kicker}</Text> : null}
      <Text accessibilityRole="header" numberOfLines={2} style={{ marginTop: 0, fontSize: 16, lineHeight: 20, fontWeight: "600", letterSpacing: -0.1, color: stage.onNight }}>{name}</Text>
      <Text numberOfLines={2} style={{ marginTop: 0, fontSize: 14, lineHeight: 20, color: stage.softOnNight }}>{line}</Text>
    </View>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: "auto", paddingTop: 8 }}>
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8 }}>
        {price ? <Text style={{ fontSize: 16, lineHeight: 20, fontWeight: "600", color: stage.onNight }}>{price}</Text> : null}
        {note ? <Text style={{ fontSize: 12, lineHeight: 16, color: stage.softOnNight }}>{note}</Text> : null}
      </View>
      <StagePill label={action} onPress={onPress} />
    </View>
  </View>;
}

/** The product itself where we have its picture, else the object for this kind of work. */
export function ProductMark({ id, object }: { id: string; object: FloatingObjectName }) {
  const media = choiceMedia(id), source = media?.pack ?? media?.logo;
  if (!media || !source) return <View style={{ width: 32, alignItems: "center" }}><FloatingObject name={object} size={30} /></View>;
  return <View style={{ width: 32, height: 32, borderRadius: 8, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: media.pack ? stage.field : media.background }}><Image source={source} resizeMode="contain" accessibilityIgnoresInvertColors style={media.pack ? { width: 32, height: 32 } : { width: 26, height: 26 }} /></View>;
}

/** The brand's own logo where we have it, else the object for this kind of work. */
export function BrandMark({ id, object }: { id: string; object: FloatingObjectName }) {
  const media = choiceMedia(id);
  if (!media?.logo) return <View style={{ width: 32, alignItems: "center" }}><FloatingObject name={object} size={30} /></View>;
  return <View style={{ width: 32, height: 32, borderRadius: 8, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: media.background }}><Image source={media.logo} resizeMode="contain" accessibilityIgnoresInvertColors style={{ width: 26, height: 26 }} /></View>;
}

/** An extra for the same visit, on or off. */
export function ExtraRow({ object, title, sub, price, on, onPress }: { object: FloatingObjectName; title: string; sub: string; price: string | null; on: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="switch" accessibilityLabel={[title, sub, price].filter(Boolean).join(", ")} aria-checked={on} accessibilityState={{ checked: on }} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, paddingVertical: 8 }}>
    <FloatingObject name={object} size={30} />
    <View style={{ flex: 1, minWidth: 0, gap: 0 }}>
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: stage.ink }}>{title}</Text>
      <Text style={{ fontSize: 12, lineHeight: 16, color: stage.soft }}>{sub}</Text>
    </View>
    {price ? <Text style={{ fontSize: 14, fontWeight: "500", color: stage.ink }}>{price}</Text> : null}
    <View style={{ width: 40, height: 24, borderRadius: 12, padding: 4, backgroundColor: on ? stage.ember : stage.fieldEdge }}><View style={{ width: 18, height: 18, borderRadius: 10, backgroundColor: stage.field, transform: [{ translateX: on ? 16 : 0 }], ...css({ transition: "transform .18s ease-out" }) }} /></View>
  </Pressable>;
}

/** Short facts with a tick. */
export function Ticks({ items }: { items: readonly string[] }) {
  return <View style={{ ...panelBox, padding: 16, gap: 8 }}>{items.map((x) => <View key={x} style={{ flexDirection: "row", gap: 8 }}>
    <View style={{ paddingTop: 4 }}><NavIcon name="check" size={16} color={stage.ember} cut={stage.panel} /></View>
    <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: stage.ink }}>{x}</Text>
  </View>)}</View>;
}

/** Who it is for, and who should keep their money. */
export function FitBoxes({ yes, no }: { yes: string; no: string }) {
  return <View style={{ flexDirection: "row", gap: 8 }}>{([["Right for you", yes, stage.panel], ["Skip it if", no, stage.plain]] as const).map(([title, line, back]) => <View key={title} style={{ flex: 1, minWidth: 0, gap: 4, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 16, backgroundColor: back }}>
    <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: stage.ink }}>{title}</Text>
    <Text style={{ fontSize: 12, lineHeight: 16, color: back === stage.plain ? stage.ink : stage.soft }}>{line}</Text>
  </View>)}</View>;
}

export function VisitSteps({ steps }: { steps: ReadonlyArray<{ title: string; line: string }> }) {
  return <View style={{ ...panelBox, padding: 16, paddingBottom: 4 }}>{steps.map((s, i) => <View key={s.title} style={{ flexDirection: "row", gap: 8 }}>
    <View style={{ width: 18, alignItems: "center" }}>
      <View style={{ width: 16, height: 16, marginTop: 0, borderRadius: 8, borderWidth: 3, borderColor: stage.ember }} />
      {i < steps.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: stage.ember }} /> : null}
    </View>
    <View style={{ flex: 1, minWidth: 0, paddingBottom: 8 }}>
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: stage.ink }}>{s.title}</Text>
      <Text style={{ fontSize: 12, lineHeight: 16, color: stage.soft }}>{s.line}</Text>
    </View>
  </View>)}</View>;
}

/** Questions and notes, closed until tapped. */
export function Folds({ items, testID }: { items: ReadonlyArray<{ title: string; lines: readonly string[] }>; testID?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = items.filter((x) => x.lines.length);
  if (!rows.length) return null;
  return <View testID={testID} style={{ ...panelBox, paddingHorizontal: 16 }}>{rows.map((x, i) => <View key={x.title} style={i ? { borderTopWidth: 1, borderTopColor: stage.line } : null}>
    <Pressable accessibilityRole="button" accessibilityLabel={x.title} aria-expanded={open === x.title} accessibilityState={{ expanded: open === x.title }} onPress={() => setOpen(open === x.title ? null : x.title)} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 20, fontWeight: "500", color: stage.ink }}>{x.title}</Text>
      <Text style={{ fontSize: 14, fontWeight: "500", color: stage.word }}>{open === x.title ? "Hide" : "Show"}</Text>
    </Pressable>
    {open === x.title ? <View style={{ gap: 8, paddingBottom: 8 }}>{x.lines.map((l) => <Text key={l} style={{ fontSize: 14, lineHeight: 20, color: stage.soft }}>{l}</Text>)}</View> : null}
  </View>)}</View>;
}

/** Small round choices in one line that can be pushed sideways. */
export function Chips({ label, options, value, onChange }: { label: string; options: readonly string[]; value: string; onChange: (v: string) => void }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel={label} contentContainerStyle={{ gap: 8 }} style={{ marginVertical: -4 }}>
    {options.map((o) => { const on = o === value; return <Pressable key={o} accessibilityRole="radio" accessibilityLabel={o} aria-checked={on} accessibilityState={{ checked: on }} onPress={() => onChange(o)} style={{ minHeight: 44, justifyContent: "center" }}>
      <View style={{ height: 40, justifyContent: "center", paddingHorizontal: 16, borderRadius: 18, backgroundColor: on ? stage.ember : stage.panel }}><Text style={{ fontSize: 14, fontWeight: "500", color: on ? stage.black : stage.ink }}>{o}</Text></View>
    </Pressable>; })}
  </ScrollView>;
}

/** One sentence the visit has to say, with a way to take the better offer. */
export function SayLine({ text, action, onClose }: { text: string; action?: DockAction | null; onClose: () => void }) {
  return <View accessibilityLiveRegion="polite" testID="visit-says" style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingLeft: 16, paddingRight: 4, paddingVertical: 4, backgroundColor: stage.noticeBg }}>
    <Text style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 20, color: stage.noticeInk, paddingVertical: 8 }}>{text}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={action?.label ?? "Close"} onPress={action?.onPress ?? onClose} style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 }}><Text style={{ fontSize: 14, fontWeight: "600", color: stage.noticeInk }}>{action?.label ?? "OK"}</Text></Pressable>
  </View>;
}

/** What is already in the visit, above the navigation. */
export function VisitBar({ count, onPress }: { count: number; onPress: () => void }) {
  return <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: (web ? "calc(76px + env(safe-area-inset-bottom))" : 92) as unknown as number, zIndex: 5, alignItems: "center", paddingHorizontal: 32 }}>
    <Pressable testID="visit-bar" accessibilityRole="button" accessibilityLabel={`${count} ${count === 1 ? "service" : "services"} in your visit. Open your visit`} onPress={onPress} style={({ pressed }) => ({ width: "100%", maxWidth: 420, height: 48, borderRadius: 24, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: stage.panel, opacity: pressed ? 0.85 : 1, ...css({ boxShadow: "0 10px 26px rgba(0,0,0,.24)" }) })}>
      <Text style={{ fontSize: 14, fontWeight: "500", color: stage.ink }}>{`${count} ${count === 1 ? "service" : "services"} in your visit`}</Text>
      <Text style={{ fontSize: 14, fontWeight: "600", color: stage.word }}>Review</Text>
    </Pressable>
  </View>;
}
