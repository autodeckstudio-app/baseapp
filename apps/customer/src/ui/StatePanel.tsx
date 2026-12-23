import { FloatingObject, type FloatingObjectName } from "./FloatingObject";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { NavIcon, type NavIconName } from "./NavIcon";
import { Pane, T } from "./kit";

/** A full, deliberate destination for an empty section, not an error banner. */
export function StatePanel({ icon, title, body, action, compact = false }: { icon: NavIconName; title: string; body: string; action?: ReactNode; /** Smaller card for inline empty states: picture beside the words. */ compact?: boolean }) {
  const { colors, name } = useExperienceTheme();
  const object = ({garage:"garage",bookings:"bookings",services:"services",wash:"wash",ceramic:"ceramic",gift:"gift",bell:"bell",layers:"layers",surface:"surface",tools:"tools"} as Partial<Record<NavIconName,FloatingObjectName>>)[icon];
  const mark = (size: number, round: number, glyph: number) => object ? <FloatingObject name={object} size={size}/> : <View style={{ width: size, height: size, borderRadius: round, backgroundColor: name === "light" ? "#E8EDF4" : "#253447", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.borderSubtle }}><NavIcon name={icon} size={glyph} color={colors.textPrimary} cut={name === "light" ? "#E8EDF4" : "#253447"} /></View>;
  // Inline: the picture and the words share a line, and the button follows underneath.
  if (compact) return <Pane pad="inset"><View style={{ gap: 14 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>{mark(56, 16, 26)}<View style={{ flex: 1, minWidth: 0, gap: 2 }}><T role="heading" style={{ fontSize: 17, lineHeight: 23 }}>{title}</T><T tone="secondary" style={{ fontSize: 14, lineHeight: 20 }}>{body}</T></View></View>
    {action ?? null}
  </View></Pane>;
  return <Pane pad="inset"><View style={{ alignItems: "center", paddingVertical: 28, paddingHorizontal: 10, gap: 18 }}>
    {mark(80, 24, 36)}
    <View style={{ alignItems: "center", gap: 10, maxWidth: 320 }}><T role="heading" style={{ textAlign: "center", fontSize: 23, lineHeight: 29 }}>{title}</T><T tone="secondary" style={{ textAlign: "center", lineHeight: 22 }}>{body}</T></View>
    {action ? <View style={{ alignSelf: "stretch", marginTop: 6 }}>{action}</View> : null}
  </View></Pane>;
}
