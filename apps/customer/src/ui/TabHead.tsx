// The name row of a page that brings its own small picture: a calendar leaf, a photo, an object.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import { HeadRow } from "./stage";

const MARK = 56;
export function TabHead({ mark, title, sub, live = false }: { mark?: ReactNode; title: string; sub?: string | null; live?: boolean | "open" }) {
  return <HeadRow testID="tab-head" title={title} sub={sub} mark={mark} live={!!live} />;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A calendar leaf with a real day on it: the next visit, or today. Takes YYYY-MM-DD. */
export function DateLeaf({ date }: { date: string }) {
  const [, month, day] = date.split("-").map(Number);
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: MARK, height: MARK, borderRadius: 14, overflow: "hidden", backgroundColor: stage.panel }}>
    <View style={{ height: 19, alignItems: "center", justifyContent: "center", backgroundColor: stage.ember }}><Text style={{ fontSize: 12, lineHeight: 15, fontWeight: "700", color: stage.onNight }}>{MONTHS[(month ?? 1) - 1]}</Text></View>
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 20, lineHeight: 24, fontWeight: "800", letterSpacing: -0.5, color: stage.ink }}>{day}</Text></View>
  </View>;
}
