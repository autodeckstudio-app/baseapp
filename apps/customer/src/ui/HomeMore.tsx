// Home's closing section: two full-width film-style cards, Gift a wash and Buy or sell a car.
// Depth follows the customer's own scroll (CSS view timeline): the photo eases back and the gift box lifts.
// Nothing runs while the page is still, browsers without it show a still photo, and less motion switches it off.
import { createElement, type ReactNode } from "react";
import { Image, Platform, Pressable, Text, View, type ImageSourcePropType, type ViewStyle } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { floor } from "@autodeck/ui/tokens";
import { GIFT_VALID_DAYS } from "@autodeck/core";
import { L } from "../lib/i18n";
import { homeScenes } from "../lib/imagery";
import { useReduceMotion } from "../lib/reduce-motion";

const web = Platform.OS === "web";
const CSS = `@media (prefers-reduced-motion: no-preference){@supports (animation-timeline: view()){
[data-film="card"]{view-timeline-name:--film}
[data-film="photo"]{transform-origin:50% 0;animation:film-photo linear both;animation-timeline:--film}
[data-film="object"]{animation:film-object linear both;animation-timeline:--film}
}}
@keyframes film-photo{from{transform:scale(1.18)}to{transform:scale(1.02)}}
@keyframes film-object{from{transform:translateY(26px) rotate(-8deg)}to{transform:translateY(-10px) rotate(5deg)}}`;
const film = (part: string, on: boolean) => (web && on ? { dataSet: { film: part } } : {}) as object;
const fill: ViewStyle = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 };

function Pill({ label, solid }: { label: string; solid?: boolean }) {
  return <View style={{ height: 44, paddingHorizontal: 20, borderRadius: 24, justifyContent: "center", backgroundColor: solid ? floor.onInk : "rgba(255,255,255,.18)", ...(web && !solid ? ({ backdropFilter: "blur(16px)" } as ViewStyle) : {}) }}>
    <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: "600", color: solid ? floor.ink : floor.onInk }}><L>{label}</L></Text>
  </View>;
}

function FilmCard({ image, kicker, title, line, label, onPress, moving, object, children }: { image: ImageSourcePropType; kicker: string; title: string; line: string; label: string; onPress: () => void; moving: boolean; object?: ReactNode; children: ReactNode }) {
  return <View {...film("card", moving)} style={{ height: 300, borderRadius: 30, overflow: "hidden", backgroundColor: floor.ink }}>
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={fill}>
      <View {...film("photo", moving)} style={fill}><Image source={image} resizeMode="cover" style={{ width: "100%", height: "100%" }} /></View>
      <View pointerEvents="none" style={{ ...fill, ...(web ? ({ backgroundImage: "linear-gradient(180deg, rgba(10,10,12,.15) 0%, rgba(10,10,12,0) 30%, rgba(10,10,12,.55) 62%, rgba(10,10,12,.94) 100%)" } as ViewStyle) : { backgroundColor: "rgba(10,10,12,.4)" }) }} />
      {object}
    </Pressable>
    <View pointerEvents="box-none" style={{ position: "absolute", left: 20, right: 20, bottom: 20, gap: 14 }}>
      <View pointerEvents="none" style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><View style={{ width: 18, height: 3, borderRadius: 2, backgroundColor: floor.studio }} /><Text style={{ fontSize: 12, fontWeight: "600", letterSpacing: 1.2, textTransform: "uppercase", color: "rgba(255,255,255,.85)" }}><L>{kicker}</L></Text></View>
        <Text accessibilityRole="header" numberOfLines={1} style={{ fontSize: 28, fontWeight: "800", letterSpacing: -1, color: floor.onInk }}><L>{title}</L></Text>
        <Text numberOfLines={1} style={{ fontSize: 14, color: "rgba(255,255,255,.85)" }}>{line}</Text>
      </View>
      <View pointerEvents="box-none" style={{ flexDirection: "row", gap: 10 }}>{children}</View>
    </View>
  </View>;
}

export function HomeMore({ onGift, onBuyCar, onSellCar, carsForSale, gutter }: { onGift?: (() => void) | undefined; onBuyCar?: (() => void) | undefined; onSellCar?: (() => void) | undefined; carsForSale: number; gutter: number }) {
  const { colors } = useExperienceTheme();
  const moving = !useReduceMotion();
  if (!onGift && !onBuyCar) return null;
  return <View testID="home-more" style={{ gap: 14, paddingHorizontal: gutter }}>
    {web && moving ? createElement("style", null, CSS) : null}
    <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: "800", letterSpacing: -1, color: colors.textPrimary }}><L>More from AutoDeck</L></Text>
    {onGift ? <FilmCard image={homeScenes.gift} kicker="For someone you like" title="Gift a wash" line={`Sent on WhatsApp. Valid ${GIFT_VALID_DAYS} days.`} label="Gift a wash" onPress={onGift} moving={moving}
      object={<View pointerEvents="none" {...film("object", moving)} style={{ position: "absolute", top: 18, right: 18 }}><Image source={homeScenes.giftBox} resizeMode="contain" style={{ width: 92, height: 88 }} /></View>}>
      <View pointerEvents="none"><Pill solid label="Send a gift" /></View>
    </FilmCard> : null}
    {onBuyCar ? <FilmCard image={homeScenes.handover} kicker="Through the studio" title="Buy or sell a car" line={carsForSale > 0 ? `${carsForSale} car${carsForSale === 1 ? "" : "s"} for sale now` : "Find your next car, or list yours"} label="Buy or sell a car" onPress={onBuyCar} moving={moving}>
      <View pointerEvents="none"><Pill solid label="See cars" /></View>
      {onSellCar ? <Pressable accessibilityRole="button" accessibilityLabel="Sell your car" onPress={onSellCar} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}><Pill label="Sell yours" /></Pressable> : null}
    </FilmCard> : null}
  </View>;
}
