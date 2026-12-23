// Services on Home: six small tiles in two rows. Each has its own object, its own tint, a name and the lowest price.
// Light travels along the tiles and the objects float; every tile stays small enough for all six to fit at once.
import { Image, Platform, Pressable, Text, View, type ImageSourcePropType, type ViewStyle } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { floor } from "@autodeck/ui/tokens";
import washObject from "../../assets/floating/small/wash.webp";
import protectObject from "../../assets/floating/small/protect.webp";
import padObject from "../../assets/floating/small/pad.webp";
import toolsObject from "../../assets/floating/small/tools.webp";
import layersObject from "../../assets/floating/small/layers.webp";
import { useReduceMotion } from "../lib/reduce-motion";
import { HomeMotionStyle, moves, rises, startAfter } from "./HomeMotionStyle";
import { NavIcon } from "./NavIcon";
import type { HomeViewProps } from "./HomeView";

const web = Platform.OS === "web";
/** The five service homes in the approved order. `tint` is the colour of the object's own material. */
const HOMES: Array<{ key: string; label: string; word: string; cats: string[]; image: ImageSourcePropType; tint: string }> = [
  { key: "washing", label: "Wash & care", word: "Wash", cats: ["washing"], image: washObject, tint: "120,150,180" },
  { key: "paint", label: "Protection", word: "Protect", cats: ["ppf", "ceramic"], image: protectObject, tint: "40,90,200" },
  { key: "detailing", label: "Detailing", word: "Detail", cats: ["coating"], image: padObject, tint: "229,100,15" },
  { key: "garage", label: "Garage", word: "Garage", cats: ["garage", "inspection", "other"], image: toolsObject, tint: "110,115,125" },
  { key: "modifications", label: "Modifications", word: "Modify", cats: ["modifications", "tinting"], image: layersObject, tint: "160,30,60" },
];
const rupeeValue = (s: string) => { const n = Number(s.replace(/[^0-9]/g, "")); return s.includes("\u20b9") && n > 0 ? n : null; };
/** The lowest real price in a home, or null. Quote-only services never set a "from" price. */
export function fromPrice(services: HomeViewProps["services"], cats: string[]): string | null {
  let best: { n: number; text: string } | null = null;
  for (const s of services) { if (!cats.includes(s.category)) continue; const n = rupeeValue(s.price); if (n !== null && (!best || n < best.n)) best = { n, text: s.price.replace(/^From /, "") }; }
  return best ? `from ${best.text}` : null;
}

export function HomeServices({ services, onCategory, onAll }: { services: HomeViewProps["services"]; onCategory: (key: string) => void; onAll: () => void }) {
  const { colors, name } = useExperienceTheme();
  const moving = !useReduceMotion(), light = name === "light";
  const tile = (tint: string, dark = false): ViewStyle => ({
    flex: 1, minWidth: 0, height: 100, borderRadius: 16, overflow: "hidden", padding: 10, justifyContent: "flex-end", borderWidth: 1,
    borderColor: dark ? floor.ink : `rgba(${tint},${light ? ".22" : ".4"})`, backgroundColor: dark ? floor.ink : colors.surface,
    ...(web ? ({ backgroundImage: dark ? "radial-gradient(circle at 85% 10%, rgba(229,100,15,.6), rgba(229,100,15,0) 60%)" : `radial-gradient(circle at 80% 12%, rgba(${tint},${light ? ".26" : ".42"}), rgba(${tint},.05) 68%)` } as ViewStyle) : {}),
  });
  const pass = (n: number) => <View pointerEvents="none" {...moves("tilelight", moving)} style={{ position: "absolute", top: -10, bottom: -10, left: 0, width: "30%", ...(web && moving ? ({ backgroundImage: "linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.5), rgba(255,255,255,0))", opacity: light ? 1 : 0.25 } as ViewStyle) : {}), ...startAfter(n * 0.25) } as ViewStyle} />;
  return <View testID="home-service-shortcuts" style={{ gap: 8, ...(web ? ({ contentVisibility: "auto", containIntrinsicSize: "auto 208px" } as ViewStyle) : {}) }}>
    <HomeMotionStyle moving={moving} />
    {[HOMES.slice(0, 3), HOMES.slice(3)].map((row, r) => <View key={r} {...rises(moving)} style={{ flexDirection: "row", gap: 8 }}>
      {row.map((h, i) => { const n = r * 3 + i; return <Pressable key={h.key} accessibilityRole="button" accessibilityLabel={h.label} onPress={() => onCategory(h.key)} style={({ pressed }) => ({ ...tile(h.tint), transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        {pass(n)}
        <View pointerEvents="none" {...moves("float", moving)} style={{ position: "absolute", top: 6, right: 6, ...startAfter(-n * 1.3) } as ViewStyle}><Image source={h.image} resizeMode="contain" accessibilityElementsHidden importantForAccessibility="no" style={{ width: 48, height: 48 }} /></View>
        <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", letterSpacing: -0.2, color: colors.textPrimary }}>{h.word}</Text>
        <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: colors.textSecondary }}>{fromPrice(services, h.cats)?.replace(/^from (.*)$/, "$1+") ?? "Ask us"}</Text>
      </Pressable>; })}
      {r === 1 ? <Pressable accessibilityRole="button" accessibilityLabel="See all services" onPress={onAll} style={({ pressed }) => ({ ...tile("", true), transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        <View style={{ position: "absolute", top: 8, left: 10, right: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ fontSize: 24, lineHeight: 30, fontWeight: "800", letterSpacing: -0.8, color: floor.onInk }}>{services.length || ""}</Text>
          <NavIcon name="proceed" size={16} color={floor.onInk} cut={floor.ink} />
        </View>
        <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", letterSpacing: -0.2, color: floor.onInk }}>See all</Text>
        <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: "rgba(255,255,255,.72)" }}>services</Text>
      </Pressable> : null}
    </View>)}
  </View>;
}
