// Picking and checking: one choice out of a few, and a panel of facts to read before booking.
import type { ReactNode } from "react";
import { Platform, Pressable, Switch, Text, View, type ViewStyle } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import { panelBox } from "./floor";

const edge = (on: boolean) => ({ borderWidth: 1.5, borderColor: on ? stage.ink : "transparent" });

/** One way of doing it. The chosen one has a dark rim; nothing else moves. */
export function Choice({ title, sub, value, on, disabled = false, onPress }: { title: string; sub?: string | null; value?: string | null; on: boolean; disabled?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityLabel={title} aria-checked={on} accessibilityState={{ checked: on, selected: on, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ ...panelBox, borderRadius: 14, ...edge(on), minHeight: 48, paddingHorizontal: 16, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 8, opacity: disabled ? 0.55 : pressed ? 0.75 : 1 })}>
    <View style={{ flex: 1, minWidth: 0, gap: 0 }}>
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: stage.ink }}>{title}</Text>
      {sub ? <Text style={{ fontSize: 12, lineHeight: 16, color: stage.soft }}>{sub}</Text> : null}
    </View>
    {value ? <Text style={{ fontSize: 14, fontWeight: "500", color: stage.ink, fontVariant: ["tabular-nums"] }}>{value}</Text> : null}
  </Pressable>;
}
export const Choices = ({ label, children }: { label: string; children: ReactNode }) => <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: 8 }}>{children}</View>;

/** Exactly a third of the row, gaps included. */
const third = (Platform.OS === "web" ? "calc((100% - 16px) / 3)" : "31%") as ViewStyle["width"];
/** A small box to press: a day or a time. */
export function PickBox({ label, on, night = false, third: wide = false, disabled = false, onPress, children }: { label: string; on: boolean; night?: boolean; third?: boolean; disabled?: boolean; onPress: () => void; children: ReactNode }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on, ...(disabled ? { disabled } : {}) }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ ...panelBox, borderRadius: 14, ...edge(on), ...(on && night ? { backgroundColor: stage.ink, boxShadow: "none" } : {}), minHeight: 44, alignItems: "center", justifyContent: "center", ...(wide ? { width: third } : {}), opacity: disabled ? 0.45 : pressed ? 0.75 : 1 })}>{children}</Pressable>;
}

const half = (Platform.OS === "web" ? "calc((100% - 8px) / 2)" : "48%") as ViewStyle["width"];
/** One of several things that can all be true: two boxes to a row, the picked ones with a dark rim. */
export function TickBox({ label, on, onPress, one = false, children }: { label: string; on: boolean; onPress: () => void; /** Only one may be picked. */ one?: boolean; children: ReactNode }) {
  return <Pressable accessibilityRole={one ? "radio" : "checkbox"} accessibilityLabel={label} aria-checked={on} accessibilityState={{ checked: on }} onPress={onPress} style={({ pressed }) => ({ ...panelBox, borderRadius: 14, ...edge(on), width: half, minHeight: 48, paddingHorizontal: 16, justifyContent: "center", opacity: pressed ? 0.75 : 1 })}>{children}</Pressable>;
}

export type Fact = { label: string; value: string | readonly string[]; strong?: boolean };
/** Label on the left, the answer on the right. */
export function Facts({ rows, title, testID }: { rows: ReadonlyArray<Fact | null | false | undefined>; title?: string | null; testID?: string }) {
  const real = rows.filter(Boolean) as Fact[];
  if (!real.length && !title) return null;
  return <View testID={testID} style={{ ...panelBox, paddingHorizontal: 16, paddingVertical: 8 }}>{title ? <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: stage.ink, paddingVertical: 8 }}>{title}</Text> : null}{real.map((r, i) => <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", gap: 16, paddingVertical: 8 }}>
    <Text style={{ flexShrink: 0, maxWidth: "55%", fontSize: 14, lineHeight: 20, color: r.strong ? stage.ink : stage.soft, fontWeight: r.strong ? "600" : "400" }}>{r.label}</Text>
    <View style={{ flex: 1, minWidth: 0 }}>{(typeof r.value === "string" ? [r.value] : r.value).map((v, n) => <Text key={n} style={{ textAlign: "right", fontSize: 14, lineHeight: 20, fontWeight: r.strong ? "600" : "500", color: stage.ink, fontVariant: ["tabular-nums"] }}>{v}</Text>)}</View>
  </View>)}</View>;
}

/** On or off, dark when on. The row beside it says what it is for. */
export function OnOff({ value, label, onChange, disabled = false }: { value: boolean; label: string; onChange: (on: boolean) => void; disabled?: boolean }) {
  return <Switch value={value} disabled={disabled} onValueChange={onChange} accessibilityLabel={label} trackColor={{ false: stage.fieldEdge, true: stage.ember }} thumbColor={stage.onPicture} {...({ activeThumbColor: stage.onPicture } as object)} />;
}
