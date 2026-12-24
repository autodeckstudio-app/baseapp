// The film card: a full photo, a dark lower edge for the words, and depth that follows the customer's own scroll.
// Used by Home, by the opening scene of every main page and by the live booking card, so they read as one app.
// Nothing runs while the page is still; browsers without scroll timelines and less motion get a still photo.
import { createElement, type ReactNode } from "react";
import { Image, Platform, Pressable, Text, View, type ImageSourcePropType, type ViewStyle } from "react-native";
import { floor } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";

const web = Platform.OS === "web";
const CSS = `@media (prefers-reduced-motion: no-preference){
[data-film-in]{animation:film-in .32s cubic-bezier(.2,.8,.2,1) both}
@supports (animation-timeline: view()){
[data-film="card"]{view-timeline-name:--film}
[data-film="photo"]{transform-origin:50% 0;animation:film-photo linear both;animation-timeline:--film}
[data-film="object"]{animation:film-object linear both;animation-timeline:--film}
}}
@keyframes film-in{from{transform:translateY(12px)}to{transform:none}}
@keyframes film-photo{from{transform:scale(1.18)}to{transform:scale(1.02)}}
@keyframes film-object{from{transform:translateY(26px) rotate(-8deg)}to{transform:translateY(-10px) rotate(5deg)}}`;
const part = (name: string, on: boolean, enter = false) => (web && on ? { dataSet: { film: name, ...(enter ? { filmIn: "1" } : {}) } } : {}) as object;
const fill: ViewStyle = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 };
export const SOFT_WHITE = "rgba(255,255,255,.85)";

/** White or glass pill for use on a film card. */
export function FilmPill({ label, solid, small }: { label: string; solid?: boolean; small?: boolean }) {
  return <View style={{ height: small ? 34 : 36, paddingHorizontal: small ? 12 : 16, borderRadius: 18, justifyContent: "center", backgroundColor: solid ? floor.onInk : "rgba(255,255,255,.18)", ...(web && !solid ? ({ backdropFilter: "blur(16px)" } as ViewStyle) : {}) }}>
    <Text numberOfLines={1} style={{ fontSize: small ? 13 : 14, fontWeight: "600", color: solid ? floor.ink : floor.onInk }}><L>{label}</L></Text>
  </View>;
}

export function FilmKicker({ children }: { children: string }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}><View style={{ width: 12, height: 2, borderRadius: 2, backgroundColor: floor.studio }} /><Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 12, fontWeight: "600", letterSpacing: 1.2, textTransform: "uppercase", color: SOFT_WHITE }}><L>{children}</L></Text></View>;
}

/** Children sit over the lower edge. With onPress the whole photo is one button and children keep their own. */
export function FilmCard({ image, object, height, moving, enter = false, onPress, label, testID, children }: { image: ImageSourcePropType; object?: ReactNode; height: number; moving: boolean; enter?: boolean; onPress?: () => void; label?: string; testID?: string; children: ReactNode }) {
  const scene = <>
    <View {...part("photo", moving)} style={fill}><Image source={image} resizeMode="cover" accessibilityIgnoresInvertColors style={{ width: "100%", height: "100%" }} /></View>
    <View pointerEvents="none" style={{ ...fill, ...(web ? ({ backgroundImage: "linear-gradient(180deg, rgba(10,10,12,.15) 0%, rgba(10,10,12,0) 30%, rgba(10,10,12,.55) 62%, rgba(10,10,12,.94) 100%)" } as ViewStyle) : { backgroundColor: "rgba(10,10,12,.4)" }) }} />
    {object ? <View pointerEvents="none" {...part("object", moving)} style={{ position: "absolute", top: 12, right: 12 }}>{object}</View> : null}
  </>;
  return <View testID={testID} {...part("card", moving, enter)} style={{ minHeight: height, borderRadius: 16, overflow: "hidden", backgroundColor: floor.ink, justifyContent: "flex-end" }}>
    {web && moving ? createElement("style", null, CSS) : null}
    {onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={fill}>{scene}</Pressable> : <View pointerEvents="none" style={fill}>{scene}</View>}
    <View pointerEvents="box-none" style={{ padding: 14 }}>{children}</View>
  </View>;
}
