// The dark studio on top of every customer page. Three sizes: `StageHead` for a quiet page (name and object),
// `Scene` low (a wide picture) and `Scene` show (the whole car). The silver floor in ui/floor.tsx overlaps its lower edge.
import { createElement, useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, Text, View, useWindowDimensions, type ViewStyle } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { onSideSwipe } from "@autodeck/ui/web";
import { stage, stageArt, stageHeading } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";
import { FloatingObject, type FloatingObjectName } from "./FloatingObject";
import { NavIcon, type NavIconName } from "./NavIcon";
import { installStageMotion } from "./stage-motion";
import { Ring, mark as markPart } from "./touches";

installStageMotion();
const web = Platform.OS === "web";
const fill: ViewStyle = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 };
const art = (css: string, flat = "transparent"): ViewStyle => (web ? ({ backgroundImage: css } as ViewStyle) : { backgroundColor: flat });
/** How far the floor slides over the scene. */
export const FLOOR_LIP = 20;

/** A layer the browser moves by itself. Plain element, because React Native Web drops class names. */
export function Layer({ motion, style, children, ...rest }: { motion?: string | false | undefined; style?: object; children?: ReactNode; [k: string]: unknown }) {
  if (!web) return <View pointerEvents="none" style={[fill, style as ViewStyle]}>{children}</View>;
  return createElement("div", { "aria-hidden": true, className: motion || undefined, style: { position: "absolute", inset: 0, pointerEvents: "none", ...style }, ...rest }, children);
}

/** The ceiling lights. */
export function StageTubes({ height = 150, dim = false }: { height?: number; dim?: boolean }) {
  if (!web) return null;
  return <Layer style={{ inset: "0 0 auto", height, opacity: dim ? 0.55 : 1, display: "flex", justifyContent: "space-around", padding: "0 18px", maskImage: "linear-gradient(black 20%, transparent)", WebkitMaskImage: "linear-gradient(black 20%, transparent)" }}>
    {[0, 0.12, 0.22, 0.3, 0.36].map((d) => createElement("i", { key: d, className: "st-tube", style: { width: 3, height: "100%", borderRadius: 3, background: stage.onNight, opacity: 0.34, boxShadow: stageArt.tubeGlow, animationDelay: `${d}s` } }))}
  </Layer>;
}

/** The one main action on the dark part: white, one line. It looks 36 tall; the press area is 44. */
export function StagePill({ label, onPress, testID, disabled }: { label: string; onPress: () => void; testID?: string; disabled?: boolean }) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", flexShrink: 1, opacity: disabled ? 0.6 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
    <View style={{ height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: stage.onNight, alignItems: "center", justifyContent: "center" }}><Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: stage.ink }}><L>{label}</L></Text></View>
  </Pressable>;
}
/** The second choice beside it: words only. */
export function StageWord({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, minWidth: 44, justifyContent: "center", flexShrink: 0, opacity: pressed ? 0.7 : 1 })}>
    <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "500", color: stage.onNight }}><L>{label}</L></Text>
  </Pressable>;
}

/** A quiet action on the picture: a small glass disc with its icon. It looks 38 wide; the press area is 44. */
export function StageIcon({ label, icon, onPress, testID }: { label: string; icon: NavIconName; onPress: () => void; testID?: string }) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.94 : 1 }] })}>
    <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: stage.chip, borderWidth: 1, borderColor: stage.chipEdge, ...(web ? ({ backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)" } as object) : {}) } as ViewStyle}>
      <NavIcon name={icon} size={19} color={stage.onNight} cut={stage.night} />
    </View>
  </Pressable>;
}

/** With an icon it is a quiet action. Without one it is a step to take (a bill, a yes, a booking), so it says so in words. */
export type StageAction = { label: string; onPress: () => void; testID?: string; icon?: NavIconName };
const isIcon = (a: StageAction): a is StageAction & { icon: NavIconName } => !!a.icon;

/** Headline and one short line on the left, the actions beside them on the right. Nothing piles up underneath. */
export function StageWords({ title, sub, main, other, big = false, done = false, children, testID }: { title?: string | null | undefined; sub?: string | null | undefined; main?: StageAction | null | undefined; other?: StageAction | null | undefined; big?: boolean; /** Just done: a ring closes into a tick before the headline. */ done?: boolean; children?: ReactNode; testID?: string }) {
  const acts = [other, main].filter((a): a is StageAction => !!a), last = acts[acts.length - 1];
  return <View testID={testID} pointerEvents="box-none">
    <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {done ? <Ring done size={30} /> : null}
      <View pointerEvents="none" style={{ flex: 1, minWidth: 0 }}>
        {title ? <Text accessibilityRole="header" style={{ ...stageHeading, fontSize: big ? 24 : 22, lineHeight: big ? 28 : 26, color: stage.onNight, ...(web ? ({ textWrap: "balance" } as object) : {}) } as never}>{title}</Text> : null}
        {sub ? <Text numberOfLines={2} style={{ marginTop: 4, fontSize: 13, lineHeight: 18, color: stage.softOnNight }}>{sub}</Text> : null}
      </View>
      {last ? <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 0, marginRight: isIcon(last) ? -3 : 0 }}>
        {acts.map((a) => (isIcon(a) ? <StageIcon key={a.label} {...a} /> : <StagePill key={a.label} {...a} />))}
      </View> : null}
    </View>
    {children}
  </View>;
}

/** Marks a part that answers side swipes itself; everything else on the page keeps moving its tabs. */
export function useSideSwipe(name: string | undefined, onSide: ((step: 1 | -1) => void) | undefined): object {
  const go = useRef(onSide), on = !!onSide && !!name;
  go.current = onSide;
  useEffect(() => (on ? onSideSwipe(name, (step) => go.current?.(step)) : undefined), [name, on]);
  return on ? markPart("swipe", name) : {};
}

/** A picture scene. `back` holds the picture, the words sit on its lower edge. The bar is laid over it by the page. */
export function Scene({ kind, back, gutter, bar, children, over, testID, onSide }: { /** The next (1) or the one before (-1): another car, another photo. Needs a testID. */ onSide?: ((step: 1 | -1) => void) | undefined; kind: "show" | "low"; back: ReactNode; gutter: number; bar?: ReactNode; children?: ReactNode; /** Things to press on the picture itself. */ over?: ReactNode; testID?: string }) {
  // On a wide screen the picture is as wide as the page under it, no taller, and its sides fall off into the dark.
  const wide = useWindowDimensions().width > 640;
  const side = useSideSwipe(testID, onSide);
  return <View testID={testID} {...side} style={{ width: "100%", alignItems: "center", backgroundColor: stage.black, overflow: "hidden" }}>
    <View style={{ width: "100%", maxWidth: 600, maxHeight: kind === "show" ? 640 : 430, aspectRatio: kind === "show" ? 3 / 4 : 78 / 70, ...(web ? ({ minHeight: kind === "show" ? 420 : 320 } as ViewStyle) : {}) }}>
      <Layer motion="st-far" {...(wide ? { style: { maskImage: "linear-gradient(90deg, transparent, black 14%, black 86%, transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, black 14%, black 86%, transparent)" } } : {})}>{back}</Layer>
      <View pointerEvents="none" style={{ ...fill, ...art(kind === "show" ? stageArt.showShade : stageArt.lowShade) }} />
      {over}
      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: FLOOR_LIP + 16, paddingHorizontal: gutter }}>{children}</View>
      {bar ? <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: gutter }}>{bar}</View> : null}
    </View>
  </View>;
}

/** A studio photo for a low scene; the light comes on once it has arrived. */
export function ScenePhoto({ src, position = "50% 30%", fade = true, whole = false }: { src: string; position?: string; fade?: boolean; /** Somebody's own photo: all of it, never cropped. */ whole?: boolean }) {
  const [here, setHere] = useState(false);
  if (!web) return null;
  return <>
    {createElement("img", { src, alt: "", "aria-hidden": true, decoding: "async", draggable: false, onLoad: () => setHere(true), className: here ? undefined : "st-off", style: { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: whole ? "contain" : "cover", objectPosition: position } })}
    {fade && here ? <Layer motion="st-lift" style={{ background: stage.night, opacity: 0 }} /> : null}
  </>;
}

/** The name of a quieter page, with its own object on the right, or one short action. */
export function HeadRow({ title, sub, object, mark, trailing, live, testID }: { title: string; sub?: string | null | undefined; object?: FloatingObjectName | undefined; /** Any small picture in place of the object. */ mark?: ReactNode; trailing?: ReactNode; live?: boolean; testID?: string }) {
  // On the dark band it reads white; the same row placed on the floor reads dark.
  const { name } = useExperienceTheme(), dark = name !== "light";
  return <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: dark ? 58 : 44 }}>
    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
      <Text accessibilityRole="header" numberOfLines={2} style={{ ...stageHeading, fontSize: 19, lineHeight: 24, color: dark ? stage.onNight : stage.ink } as never}><L>{title}</L></Text>
      {sub ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        {live ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: stage.ember }} /> : null}
        <Text numberOfLines={2} style={{ flexShrink: 1, fontSize: 13, lineHeight: 18, color: dark ? stage.softOnNight : stage.soft }}><L>{sub}</L></Text>
      </View> : null}
    </View>
    {trailing ? <View style={{ flexShrink: 0 }}>{trailing}</View> : mark ? <View style={{ flexShrink: 0 }}>{mark}</View> : object ? <FloatingObject name={object} size={58} /> : null}
  </View>;
}

/** Dark band for a page without a picture. */
export function StageHead({ gutter, bar, pinned = false, children }: { gutter: number; bar?: ReactNode; /** Stays in place while the page scrolls under it: no lip to overlap. */ pinned?: boolean; children?: ReactNode }) {
  return <View testID="stage-head" style={{ width: "100%", backgroundColor: stage.night, overflow: "hidden", alignItems: "center", zIndex: pinned ? 4 : 0 }}>
    <StageTubes height={120} dim />
    <View style={{ width: "100%", maxWidth: 600, paddingHorizontal: gutter, paddingBottom: pinned ? 14 : FLOOR_LIP + (children ? 18 : 8) }}>{bar}{children}</View>
  </View>;
}

/** The scene while it loads: the shape of a headline and a button. */
export function StageGhost() {
  return <View accessibilityLabel="Loading" style={{ gap: 14 }}><Ghost onNight height={24} width="60%" /><Ghost onNight height={36} width={104} radius={18} /></View>;
}

/** Placeholder while something loads. */
export function Ghost({ height, width = "100%", onNight = false, radius = 14 }: { height: number; width?: number | string; onNight?: boolean; radius?: number }) {
  return web ? createElement("div", { "aria-hidden": true, className: "st-ghost", style: { height, width, borderRadius: radius, background: onNight ? stage.tubeOnNight : stage.plain } })
    : <View style={{ height, width: width as number, borderRadius: radius, backgroundColor: onNight ? stage.tubeOnNight : stage.plain }} />;
}
