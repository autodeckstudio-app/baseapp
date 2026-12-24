import { FloatingObject, type FloatingObjectName } from "./FloatingObject";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { NavIcon, type NavIconName } from "./NavIcon";
import { cardBox } from "../lib/metrics";
import { Pane, T } from "./kit";

/** A full, deliberate destination for an empty section, not an error banner. */
export function StatePanel({ icon, title, body, action, compact = false }: { icon: NavIconName; title: string; body: string; action?: ReactNode; /** Smaller card for inline empty states: picture beside the words. */ compact?: boolean }) {
  const { colors, name } = useExperienceTheme();
  const object = ({garage:"garage",bookings:"bookings",services:"services",wash:"wash",ceramic:"ceramic",gift:"gift",bell:"bell",layers:"layers",surface:"surface",tools:"tools"} as Partial<Record<NavIconName,FloatingObjectName>>)[icon];
  const mark = (size: number, round: number, glyph: number) => object ? <FloatingObject name={object} size={size}/> : <View style={{ width: size, height: size, borderRadius: round, backgroundColor: name === "light" ? "#E8EDF4" : "#253447", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.borderSubtle }}><NavIcon name={icon} size={glyph} color={colors.textPrimary} cut={name === "light" ? "#E8EDF4" : "#253447"} /></View>;
  // Inline: picture, words and button share a line; a long button drops underneath.
  if (compact) return <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, ...cardBox(colors), padding: 12 }}>
    {mark(40, 12, 20)}
    <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 110, minWidth: 0 }}><T role="bodyStrong">{title}</T><T tone="secondary" style={{ fontSize: 13, lineHeight: 18 }}>{body}</T></View>
    {action ?? null}
  </View>;
  return <Pane pad="gap"><View style={{ alignItems: "center", paddingVertical: 12, paddingHorizontal: 10, gap: 14 }}>
    {mark(64, 16, 28)}
    <View style={{ alignItems: "center", gap: 4, maxWidth: 300 }}><T role="heading" style={{ textAlign: "center", fontSize: 15, lineHeight: 20 }}>{title}</T><T tone="secondary" style={{ textAlign: "center", fontSize: 13, lineHeight: 18 }}>{body}</T></View>
    {action ? <View style={{ maxWidth: "100%", alignItems: "center" }}>{action}</View> : null}
  </View></Pane>;
}
