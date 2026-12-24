// How a main page opens, kept low so the page itself starts on the first screen: its own photo, its own object, its name, one line of live detail and at most one action.
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { floor } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";
import { pageScenes, type PageSceneName } from "../lib/page-scenes";
import { useReduceMotion } from "../lib/reduce-motion";
import { FilmCard, FilmPill, SOFT_WHITE } from "./film";
import { FloatingObject, type FloatingObjectName } from "./FloatingObject";
import { TabHead } from "./TabHead";

export function PageScene({ scene, title, sub, action }: { scene: PageSceneName; title: string; sub?: string | null; action?: { label: string; onPress: () => void } | undefined }) {
  const moving = !useReduceMotion();
  const { image, object } = pageScenes[scene];
  return <FilmCard testID={`scene-${scene}`} image={image} height={92} moving={moving} enter object={object && !action ? <FloatingObject name={object} size={40} /> : undefined}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {/* The words stay clear of the object in the corner; with an action, the button takes that side. */}
      <View style={{ flex: 1, minWidth: 0, gap: 1, paddingRight: object && !action ? 48 : 0 }}>
        <Text accessibilityRole="header" numberOfLines={1} style={{ fontSize: 20, lineHeight: 26, fontWeight: "800", letterSpacing: -0.6, color: floor.onInk }}><L>{title}</L></Text>
        {sub ? <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, color: SOFT_WHITE }}><L>{sub}</L></Text> : null}
      </View>
      {action ? <Pressable accessibilityRole="button" accessibilityLabel={action.label} onPress={action.onPress} style={({ pressed }) => ({ flexShrink: 0, opacity: pressed ? 0.8 : 1 })}><FilmPill solid label={action.label} /></Pressable> : null}
    </View>
  </FilmCard>;
}

/** For the quieter pages: the same low row as the tabs, with the page's own object. `trailing` holds one short action. */
export function ObjectHeader({ object, title, sub, trailing }: { object: FloatingObjectName; title: string; sub?: string | null; trailing?: ReactNode }) {
  const row = <TabHead mark={<FloatingObject name={object} size={44} />} title={title} {...(sub ? { sub } : {})} />;
  if (!trailing) return row;
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><View style={{ flex: 1, minWidth: 0 }}>{row}</View><View style={{ flexShrink: 0 }}>{trailing}</View></View>;
}
