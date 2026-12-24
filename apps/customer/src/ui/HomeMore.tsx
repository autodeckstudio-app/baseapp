// Home's closing section: two full-width film cards, Gift a wash and Buy or sell a car.
import { type ReactNode } from "react";
import { Image, Pressable, Text, View, type ImageSourcePropType } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { floor } from "@autodeck/ui/tokens";
import { GIFT_VALID_DAYS } from "@autodeck/core";
import { L } from "../lib/i18n";
import { homeScenes } from "../lib/imagery";
import { useReduceMotion } from "../lib/reduce-motion";
import { FilmCard, FilmKicker, FilmPill, SOFT_WHITE } from "./film";

function MoreCard({ image, kicker, title, line, label, onPress, moving, object, children }: { image: ImageSourcePropType; kicker: string; title: string; line: string; label: string; onPress: () => void; moving: boolean; object?: ReactNode; children: ReactNode }) {
  // What it is on the left, what you can do on the right: one row.
  return <FilmCard image={image} height={148} label={label} onPress={onPress} moving={moving} object={object}>
    <View pointerEvents="box-none" style={{ gap: 2 }}>
      <View pointerEvents="none"><FilmKicker>{kicker}</FilmKicker></View>
      <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View pointerEvents="none" style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text accessibilityRole="header" numberOfLines={1} style={{ fontSize: 18, fontWeight: "800", letterSpacing: -0.5, color: floor.onInk }}><L>{title}</L></Text>
          <Text numberOfLines={1} style={{ fontSize: 13, color: SOFT_WHITE }}>{line}</Text>
        </View>
        <View pointerEvents="box-none" style={{ flexShrink: 0, flexDirection: "row", gap: 8 }}>{children}</View>
      </View>
    </View>
  </FilmCard>;
}

export function HomeMore({ onGift, onBuyCar, onSellCar, carsForSale, gutter }: { onGift?: (() => void) | undefined; onBuyCar?: (() => void) | undefined; onSellCar?: (() => void) | undefined; carsForSale: number; gutter: number }) {
  const { colors } = useExperienceTheme();
  const moving = !useReduceMotion();
  if (!onGift && !onBuyCar) return null;
  return <View testID="home-more" style={{ gap: 10, paddingHorizontal: gutter }}>
    <Text accessibilityRole="header" style={{ fontSize: 17, lineHeight: 22, fontWeight: "700", letterSpacing: -0.4, color: colors.textPrimary }}><L>More from AutoDeck</L></Text>
    {onGift ? <MoreCard image={homeScenes.gift} kicker="For someone you like" title="Gift a wash" line={`On WhatsApp, valid ${GIFT_VALID_DAYS} days`} label="Gift a wash" onPress={onGift} moving={moving}
      object={<Image source={homeScenes.giftBox} resizeMode="contain" style={{ width: 64, height: 62 }} />}>
      <View pointerEvents="none"><FilmPill small solid label="Send a gift" /></View>
    </MoreCard> : null}
    {onBuyCar ? <MoreCard image={homeScenes.handover} kicker="Through the studio" title="Buy or sell" line={carsForSale > 0 ? `${carsForSale} car${carsForSale === 1 ? "" : "s"} for sale` : "Find or list a car"} label="Buy or sell a car" onPress={onBuyCar} moving={moving}>
      <View pointerEvents="none"><FilmPill small solid label="See cars" /></View>
      {onSellCar ? <Pressable accessibilityRole="button" accessibilityLabel="Sell your car" onPress={onSellCar} hitSlop={4} style={({ pressed }) => ({ paddingVertical: 5, marginVertical: -5, opacity: pressed ? 0.8 : 1 })}><FilmPill small label="Sell yours" /></Pressable> : null}
    </MoreCard> : null}
  </View>;
}
