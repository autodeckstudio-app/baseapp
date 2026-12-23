// The next booking as a photo card, in the same style as the live card and Home.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { floor } from "@autodeck/ui/tokens";
import { daysUntilLabel } from "../lib/bookings-view";
import { pageScenes } from "../lib/page-scenes";
import { useReduceMotion } from "../lib/reduce-motion";
import { FilmCard, FilmKicker, SOFT_WHITE } from "./film";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function NextVisitHero({ date, today, time, title, car, status, onPress, children, trailingAction }: { date: string; today: string; time: string; title: string; car: string; status: string; onPress: () => void; children?: ReactNode; trailingAction?: ReactNode }) {
  const moving = !useReduceMotion();
  const when = `${Number(date.slice(8, 10))} ${MON[Number(date.slice(5, 7)) - 1] ?? ""}`;
  return <View style={{ gap: 10 }}>
    <FilmCard image={pageScenes.bookings.image} height={148} moving={moving} enter onPress={onPress} label={`Next visit, ${title}, ${daysUntilLabel(date, today)}`}>
      <View pointerEvents="none" style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <FilmKicker>{daysUntilLabel(date, today)}</FilmKicker>
          <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: floor.onInk }}>{status}</Text>
        </View>
        <Text numberOfLines={1} style={{ fontSize: 20, lineHeight: 27, fontWeight: "800", letterSpacing: -0.5, color: floor.onInk }}>{title}</Text>
        <Text style={{ fontSize: 14, lineHeight: 19, color: SOFT_WHITE }}>{[when, time, car].filter(Boolean).join(" · ")}</Text>
      </View>
    </FilmCard>
    {trailingAction}
    {children}
  </View>;
}
