// "Its story": the car's visits, where it is now and what comes next, on one line that slides sideways.
import { useRef } from "react";
import { Platform, ScrollView, Text, View, type ViewStyle } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import type { LinePoint } from "../lib/car-line";
import { L } from "../lib/i18n";
import { FloatingObject } from "./FloatingObject";
import { Section } from "./floor";

/** What has scrolled past fades out at the page edge instead of being cut. */
const EDGE = (Platform.OS === "web" ? { maskImage: "linear-gradient(to right, transparent, black 20px)", WebkitMaskImage: "linear-gradient(to right, transparent, black 20px)" } : {}) as ViewStyle;
const STEP = 104, DOT = 16;

export function CarLine({ points, gutter }: { points: LinePoint[]; gutter: number }) {
  const list = useRef<ScrollView>(null);
  const now = points.findIndex((p) => p.state === "now");
  if (!points.length) return null;
  return <Section name="Its story" testID="car-line">
    <ScrollView ref={list} horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Care timeline" onContentSizeChange={() => list.current?.scrollTo({ x: Math.max(0, now - 1) * STEP, animated: false })} style={{ marginHorizontal: -gutter, ...EDGE }} contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 4 }}>
      {points.map((p, i) => {
        const last = i === points.length - 1;
        return <View key={p.key} accessible accessibilityLabel={`${p.title}, ${p.when}`} style={{ width: STEP }}>
          <FloatingObject name={p.object} size={32} />
          <View style={{ flexDirection: "row", alignItems: "center", marginVertical: 8 }}>
            <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: p.state === "now" ? 4 : 3, borderColor: p.state === "next" ? stage.tube : stage.ember, backgroundColor: stage.panel }} />
            <View style={{ flex: 1, height: 3, backgroundColor: last ? "transparent" : i < now ? stage.ember : stage.tube }} />
          </View>
          <Text numberOfLines={1} style={{ paddingRight: 8, fontSize: 14, lineHeight: 20, fontWeight: "600", color: stage.ink }}><L>{p.title}</L></Text>
          <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: stage.soft }}>{p.when}</Text>
        </View>;
      })}
    </ScrollView>
  </Section>;
}
