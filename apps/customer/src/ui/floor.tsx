// The silver floor under the studio scene, and the few pieces every page is made of:
// a section with a bold name, a light panel with rows, the light tube, the material tiles and the dark ticket.
import { createElement, type ReactNode } from "react";
import { Platform, Pressable, Text, View, type ViewStyle } from "react-native";
import { stage, stageArt, stageHeading } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";
import { FloatingObject, type FloatingObjectName } from "./FloatingObject";
import { FLOOR_LIP } from "./stage";

export { Ghost } from "./stage";

const web = Platform.OS === "web";
const art = (css: string, flat: string): ViewStyle => (web ? ({ backgroundImage: css, backgroundColor: flat } as ViewStyle) : { backgroundColor: flat });
const shadow = (css: string): ViewStyle => (web ? ({ boxShadow: css } as ViewStyle) : {});

export function Floor({ children, gutter, gap = 28, bottom, flat = false }: { children: ReactNode; gutter: number; gap?: number; bottom: number; /** Under a pinned bar: no rounded lip. */ flat?: boolean }) {
  return <View testID="floor" style={{ flexGrow: 1, zIndex: 3, marginTop: flat ? 0 : -FLOOR_LIP, borderTopLeftRadius: flat ? 0 : 24, borderTopRightRadius: flat ? 0 : 24, ...art(stageArt.floor, stage.silver), ...(flat ? {} : shadow(stageArt.floorEdge)) }}>
    <View style={{ width: "100%", maxWidth: 600, alignSelf: "center", paddingHorizontal: gutter, paddingTop: 22, paddingBottom: (web ? `calc(${bottom}px + env(safe-area-inset-bottom))` : bottom) as unknown as number, gap }}>{children}</View>
  </View>;
}

export const panelBox: ViewStyle = { borderRadius: 18, backgroundColor: stage.panel, ...shadow(stageArt.panelEdge) };

export function SectionName({ children, side }: { children: string; side?: ReactNode }) {
  return <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
    <Text accessibilityRole="header" style={{ ...stageHeading, flexShrink: 1, fontSize: 18, lineHeight: 23, color: stage.ink } as never}><L>{children}</L></Text>
    {side}
  </View>;
}

export function Section({ name, side, children, testID, gap = 11 }: { name?: string | undefined; side?: ReactNode; children: ReactNode; testID?: string; gap?: number }) {
  return <View testID={testID} style={{ gap }}>{name ? <SectionName side={side}>{name}</SectionName> : null}{children}</View>;
}

/** Rows in one light panel, split by hairlines. Falsy children are skipped. */
export function Panel({ children, testID }: { children: ReactNode; testID?: string }) {
  const rows = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean) as ReactNode[];
  if (!rows.length) return null;
  return <View testID={testID} style={{ ...panelBox, paddingHorizontal: 14, paddingVertical: 2 }}>{rows.map((r, i) => <View key={(r as { key?: string }).key ?? i} style={i ? { borderTopWidth: 1, borderTopColor: stage.line } : null}>{r}</View>)}</View>;
}

export type PanelRowProps = { object?: FloatingObjectName | undefined; mark?: ReactNode; title: string; sub?: string | null | undefined; /** The orange word on the right: what a press does. */ word?: string | null | undefined; value?: string | null | undefined; onPress?: (() => void) | undefined; label?: string | undefined; testID?: string | undefined; tone?: "danger" | undefined; children?: ReactNode };
/** What it is on the left, what you can do on the right. */
export function PanelRow({ object, mark, title, sub, word, value, onPress, label, testID, tone, children }: PanelRowProps) {
  const inside = <>
    {mark ?? (object ? <FloatingObject name={object} size={40} /> : null)}
    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
      <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: "700", color: tone === "danger" ? stage.danger : stage.ink }}><L>{title}</L></Text>
      {sub ? <Text style={{ fontSize: 13, lineHeight: 18, color: stage.soft }}><L>{sub}</L></Text> : null}
      {children}
    </View>
    {value ? <Text style={{ fontSize: 15, fontWeight: "700", color: stage.ink, flexShrink: 0 }}>{value}</Text> : null}
    {word ? <Text style={{ fontSize: 14, fontWeight: "600", color: stage.word, flexShrink: 0 }}><L>{word}</L></Text> : null}
  </>;
  const box: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingVertical: 9 };
  if (!onPress) return <View testID={testID} style={box}>{inside}</View>;
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label ?? [title, sub].filter(Boolean).join(", ")} onPress={onPress} style={({ pressed }) => ({ ...box, opacity: pressed ? 0.65 : 1 })}>{inside}</Pressable>;
}

/** The one meter used everywhere: light filling a tube. */
export function Tube({ value, onNight = false, label }: { value: number | null; onNight?: boolean; label?: string }) {
  const at = value === null ? 0 : Math.max(0, Math.min(1, value));
  return <View accessible={!!label} accessibilityRole={label ? "image" : undefined} accessibilityLabel={label} style={{ height: 8, borderRadius: 8, backgroundColor: onNight ? stage.tubeOnNight : stage.tube, ...shadow("inset 0 1px 2px rgba(0,0,0,.2)") }}>
    {at > 0 && web ? createElement("div", { "aria-hidden": true, style: { position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.round(at * 100)}%` } },
      createElement("div", { className: "st-fill st-grow", style: { position: "absolute", inset: 0, borderRadius: 8, background: onNight ? stageArt.fillOnNight : stageArt.fill, boxShadow: onNight ? stageArt.fillGlow : "none" } }),
      createElement("div", { className: "st-bead", style: { position: "absolute", inset: 0 } }, createElement("i", { style: { position: "absolute", right: -4, top: -4, width: 16, height: 16, borderRadius: 8, background: stageArt.bead } }))) : at > 0 ? <View style={{ width: `${Math.round(at * 100)}%`, height: 8, borderRadius: 8, backgroundColor: stage.ember }} /> : null}
  </View>;
}

/** The way on from a section: words only, orange. */
export function MoreLine({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, marginBottom: -12, justifyContent: "center", alignSelf: "flex-start", opacity: pressed ? 0.65 : 1 })}><Text style={{ fontSize: 14, fontWeight: "600", color: stage.word }}><L>{label}</L></Text></Pressable>;
}

/** The dark card held up at the counter. */
export function Ticket({ line, code, children }: { line: string; code?: string | null; children?: ReactNode }) {
  return <View style={{ borderRadius: 18, padding: 18, alignItems: "center", gap: 4, ...art(stageArt.ticket, stage.night), ...shadow(stageArt.ticketEdge) }}>
    <Text style={{ fontSize: 14, color: stage.softOnNight, textAlign: "center" }}><L>{line}</L></Text>
    {code ? <Text selectable accessibilityLabel={`Code ${code.split("").join(" ")}`} style={{ ...stageHeading, fontSize: 42, lineHeight: 50, letterSpacing: 5, marginRight: -5, color: stage.onNight } as never}>{code}</Text> : null}
    {children}
  </View>;
}

export type Material = "water" | "lacquer" | "foam" | "steel" | "film";
/** One kind of care, shown as the material it is about. */
export function MaterialTile({ material, object, name, line, wide, onPress, label }: { material: Material; object: FloatingObjectName; name: string; line: string; wide?: boolean; onPress: () => void; label?: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label ?? name} onPress={onPress} style={({ pressed }) => ({ flex: 1, minWidth: 0, height: wide ? 98 : 118, borderRadius: 18, overflow: "hidden", padding: 11, justifyContent: "flex-end", ...(web ? ({ background: stageArt[material], boxShadow: stageArt.tileEdge } as ViewStyle) : { backgroundColor: stage.night }), transform: [{ scale: pressed ? 0.97 : 1 }] })}>
    <View pointerEvents="none" style={{ position: "absolute", right: -6, top: -4 }}><FloatingObject name={object} size={76} /></View>
    <Text numberOfLines={1} style={{ fontSize: 15, lineHeight: 19, fontWeight: "700", color: stage.onNight }}><L>{name}</L></Text>
    <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: stage.softOnNight }}>{line}</Text>
  </Pressable>;
}
