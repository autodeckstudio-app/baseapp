// The top of the main tabs (owner, 24 Dec 2026): one low row, never a big plain heading.
// Every tab has the same shape and its own character: its own object on the left, its name, and one live detail.
// Bookings shows the day on a calendar leaf, Services and My cars their own object. You opens with the customer.
import type { ReactNode } from "react";
import { Image, Text, View, type ImageSourcePropType, type TextStyle } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { floor } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";
import { NavIcon, type NavIconName } from "./NavIcon";

/** Shared by the tab name and Home's headline. */
export const tabTitle: TextStyle = { fontSize: 20, lineHeight: 26, fontWeight: "800", letterSpacing: -0.6 };
const MARK = 44;

export function TabHead({ mark, title, sub, live = false }: { mark: ReactNode; title: string; sub?: string | null; live?: boolean | "open" }) {
  const { colors } = useExperienceTheme();
  return <View testID="tab-head" style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: MARK }}>
    {mark}
    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
      <Text accessibilityRole="header" numberOfLines={1} style={{ ...tabTitle, color: colors.textPrimary }}><L>{title}</L></Text>
      {sub ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        {live ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: live === "open" ? floor.done : floor.studio }} /> : null}
        <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 13, lineHeight: 18, color: colors.textSecondary }}>{sub}</Text>
      </View> : null}
    </View>
  </View>;
}

/** The tab's own object, from the light web copies. */
export function TabObject({ image }: { image: ImageSourcePropType }) {
  return <Image source={image} resizeMode="contain" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: MARK, height: MARK }} />;
}

/** For a page without an object of its own: a dark tile the size of the calendar leaf. */
export function IconMark({ icon }: { icon: NavIconName }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: MARK, height: MARK, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: floor.ink }}><NavIcon name={icon} cut={floor.ink} color={floor.onInk} size={20} /></View>;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
/** A calendar leaf with a real day on it: the next visit, or today. Takes YYYY-MM-DD. */
export function DateLeaf({ date }: { date: string }) {
  const { colors } = useExperienceTheme();
  const [, month, day] = date.split("-").map(Number);
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: MARK, height: MARK, borderRadius: 12, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSubtle }}>
    <View style={{ height: 15, alignItems: "center", justifyContent: "center", backgroundColor: floor.ink }}><Text style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", letterSpacing: 1, color: floor.onInk }}>{MONTHS[(month ?? 1) - 1]}</Text></View>
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 16, lineHeight: 22, fontWeight: "800", letterSpacing: -0.5, color: colors.textPrimary }}>{day}</Text></View>
  </View>;
}
