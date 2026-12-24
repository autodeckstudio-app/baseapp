// The Club on Home: the member's black card floating under slow light, one line about the plan, all pressable.
// With a plan it shows the washes left and a button to use one; without one it invites.
import { Image, Platform, Pressable, Text, View, type ViewStyle } from "react-native";
import { floor } from "@autodeck/ui/tokens";
import memberCard from "../../assets/floating/club.webp";
import wordmark from "../../assets/brand/wordmark-dark.png";
import { L } from "../lib/i18n";
import { useReduceMotion } from "../lib/reduce-motion";
import { AdMonogram } from "./AdMonogram";
import { HomeMotionStyle, moves, rises } from "./HomeMotionStyle";
import { NavIcon } from "./NavIcon";
import type { HomeViewProps } from "./home-view";

const web = Platform.OS === "web";
const SOFT = "rgba(255,255,255,.72)";
const layer: ViewStyle = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 };
const paint = (css: string): ViewStyle => (web ? ({ backgroundImage: css } as ViewStyle) : {});
/** Looks 36 tall; the press area around it is 44. */
const PILL: ViewStyle = { height: 36, paddingHorizontal: 16, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: floor.onInk };

export function HomeClub({ club, onOpen, onUseWash }: { club: HomeViewProps["club"]; onOpen: () => void; onUseWash?: (() => void) | undefined }) {
  const moving = !useReduceMotion();
  const used = club && club.total > 0 ? Math.max(0, Math.min(1, club.left / club.total)) : 0;
  return <View testID="home-club" {...rises(moving)} style={{ borderRadius: 16, overflow: "hidden", backgroundColor: floor.ink, borderWidth: 1, borderColor: "rgba(214,140,82,.45)", ...(web ? ({ boxShadow: "0 14px 30px rgba(17,17,19,.22)", contentVisibility: "auto", containIntrinsicSize: "auto 112px" } as ViewStyle) : {}) }}>
    <HomeMotionStyle moving={moving} />
    {/* Copper light behind the card, then one slow pass of light over everything. */}
    <View pointerEvents="none" {...moves("glow", moving)} style={{ position: "absolute", top: -60, right: -70, width: 300, height: 260, ...paint("radial-gradient(closest-side, rgba(229,100,15,.55), rgba(229,100,15,.14) 55%, rgba(229,100,15,0))") }} />
    <View pointerEvents="none" style={{ ...layer, ...paint("linear-gradient(100deg, rgba(17,17,19,.96) 30%, rgba(17,17,19,.35) 70%, rgba(17,17,19,.1))") }} />
    <View pointerEvents="none" {...moves("light", moving)} style={{ position: "absolute", top: -20, bottom: -20, left: 0, width: "22%", ...(moving ? paint("linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.13), rgba(255,255,255,0))") : {}) }} />

    <Pressable accessibilityRole="button" accessibilityLabel={club ? "View plan" : "Explore the Club"} onPress={onOpen} style={({ pressed }) => ({ ...layer, backgroundColor: pressed ? "rgba(255,255,255,.05)" : "transparent" })} />
    <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 14, paddingRight: 8, paddingVertical: 12 }}>
      <View pointerEvents="none" style={{ flex: 1, minWidth: 0, gap: 9 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Image source={wordmark} resizeMode="contain" accessibilityLabel="AutoDeck" style={{ width: 72, height: 11 }} /><Text style={{ fontSize: 12, fontWeight: "600", letterSpacing: 3, color: floor.onInk }}>CLUB</Text></View>
        {club ? <View style={{ gap: 6 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", letterSpacing: -0.5, color: floor.onInk }}>{`${club.left} wash${club.left === 1 ? "" : "es"} left`}</Text>
          <View accessibilityLabel={`${club.left} of ${club.total} washes left`} style={{ height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,.18)", overflow: "hidden" }}><View style={{ width: `${Math.round(used * 100)}%`, height: 4, borderRadius: 2, backgroundColor: floor.studio }} /></View>
          <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, color: SOFT }}>{[`${club.left} of ${club.total}`, club.detail].filter(Boolean).join(" \u00b7 ")}</Text>
        </View> : <View style={{ gap: 2 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", letterSpacing: -0.5, color: floor.onInk }}><L>Always clean</L></Text>
          <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, color: SOFT }}><L>Washes on a plan</L></Text>
        </View>}
      </View>
      <View pointerEvents="box-none" style={{ alignItems: "center", marginLeft: 6 }}>
        <View pointerEvents="none" {...moves("card", moving)} style={{ width: 112, height: 82, alignItems: "center", justifyContent: "center" }}>
          <Image source={memberCard} resizeMode="contain" accessibilityIgnoresInvertColors style={{ position: "absolute", width: 112, height: 82 }} />
          <View style={{ transform: [{ rotate: "14deg" }], alignItems: "center", gap: 4, opacity: 0.95 }}>
            <AdMonogram theme="dark" width={31} />
            <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 14, fontWeight: "600", letterSpacing: 2, textTransform: "uppercase", color: "rgba(240,190,150,.95)" }}>{club?.tier ?? "Club"}</Text>
          </View>
        </View>
        {club && onUseWash ? <Pressable accessibilityRole="button" accessibilityLabel="Use a wash" onPress={onUseWash} style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", opacity: pressed ? 0.85 : 1 })}><View style={PILL}><Text style={{ fontSize: 13, fontWeight: "600", color: floor.ink }}><L>Use a wash</L></Text></View></Pressable> : null}
      </View>
      {club && onUseWash ? null : <View pointerEvents="none" style={{ width: 28, alignItems: "center" }}><NavIcon name="proceed" size={19} color={floor.onInk} cut={floor.ink} /></View>}
    </View>
  </View>;
}
