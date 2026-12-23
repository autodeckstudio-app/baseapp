// How a main page opens: its own photo, its own object, its name, one line of live detail and at most one action.
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { floor } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";
import { pageScenes, type PageSceneName } from "../lib/page-scenes";
import { useReduceMotion } from "../lib/reduce-motion";
import { FilmCard, FilmKicker, FilmPill, SOFT_WHITE } from "./film";
import { FloatingObject } from "./FloatingObject";
import { T } from "./kit";

export function PageScene({ scene, kicker, title, sub, action }: { scene: PageSceneName; kicker?: string; title: string; sub?: string | null; action?: { label: string; onPress: () => void } | undefined }) {
  const moving = !useReduceMotion();
  const { image, object } = pageScenes[scene];
  return <FilmCard testID={`scene-${scene}`} image={image} height={action ? 236 : 190} moving={moving} enter object={object ? <FloatingObject name={object} size={64} /> : undefined}>
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        {kicker ? <FilmKicker>{kicker}</FilmKicker> : null}
        <Text accessibilityRole="header" numberOfLines={1} style={{ fontSize: 28, lineHeight: 34, fontWeight: "800", letterSpacing: -1, color: floor.onInk }}><L>{title}</L></Text>
        {sub ? <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 20, color: SOFT_WHITE }}><L>{sub}</L></Text> : null}
      </View>
      {action ? <Pressable accessibilityRole="button" accessibilityLabel={action.label} onPress={action.onPress} style={({ pressed }) => ({ alignSelf: "flex-start", opacity: pressed ? 0.8 : 1 })}><FilmPill solid label={action.label} /></Pressable> : null}
    </View>
  </FilmCard>;
}

/** For the quieter pages (alerts, settings, messages): the object, the name and one action share a single line. */
export function ObjectHeader({ object, title, sub, trailing }: { object: "bell" | "tools" | "document" | "layers"; title: string; sub?: string | null; trailing?: ReactNode }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64 }}>
    <FloatingObject name={object} size={56} />
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Text accessibilityRole="header" numberOfLines={1}><T role="title" style={{ fontSize: 22, lineHeight: 28, fontWeight: "700" } as never}>{title}</T></Text>
      {sub ? <T role="caption" tone="secondary">{sub}</T> : null}
    </View>
    {trailing ? <View style={{ height: 44, justifyContent: "center" }}>{trailing}</View> : null}
  </View>;
}
