// Two photo tiles that lead on from a page, so no page is a dead end. Each picture is the one its page opens with.
import { Image, Pressable, Text, View, type ImageSourcePropType } from "react-native";
import { useRouter } from "expo-router";
import { floor } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";
import { pageScenes } from "../lib/page-scenes";
import { SectionTitle } from "./kit";

const PLACES = {
  services: { title: "Services", line: "Wash, protect, repair", href: "/(tabs)/catalogue", image: pageScenes.protection.image },
  club: { title: "Club", line: "Washes on a plan", href: "/(tabs)/membership", image: pageScenes.club.image },
  garage: { title: "Garage", line: "Check-ups, repairs", href: "/(tabs)/repairs", image: pageScenes.garage.image },
  cars: { title: "Buy and sell", line: "Through the studio", href: "/(tabs)/cars", image: pageScenes.cars.image },
  gifts: { title: "Gift a wash", line: "Sent on WhatsApp", href: "/(tabs)/gifts", image: pageScenes.gifts.image },
  bookings: { title: "Bookings", line: "Your visits", href: "/(tabs)/bookings", image: pageScenes.bookings.image },
  quotes: { title: "Your quotes", line: "Say yes or no", href: "/(tabs)/quotes", image: pageScenes.quotes.image },
} satisfies Record<string, { title: string; line: string; href: string; image: ImageSourcePropType }>;
export type Place = keyof typeof PLACES;

export function ExploreNext({ to, title = "Explore next" }: { to: Place[]; title?: string }) {
  const router = useRouter();
  return <View testID="explore-next" style={{ gap: 12 }}>
    <SectionTitle>{title}</SectionTitle>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
      {to.map((k) => { const p = PLACES[k]; return <Pressable key={k} accessibilityRole="button" accessibilityLabel={`${p.title}. ${p.line}`} onPress={() => router.navigate(p.href as never)} style={({ pressed }) => ({ flexGrow: 1, flexBasis: "45%", height: 132, borderRadius: 24, overflow: "hidden", backgroundColor: floor.ink, justifyContent: "flex-end", opacity: pressed ? 0.85 : 1 })}>
        <Image source={p.image} resizeMode="cover" accessibilityIgnoresInvertColors style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }} />
        <View style={{ paddingHorizontal: 14, paddingTop: 34, paddingBottom: 12, gap: 1, backgroundImage: "linear-gradient(180deg, rgba(10,10,12,0) 0%, rgba(10,10,12,.88) 70%)" } as never}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "700", color: floor.onInk }}><L>{p.title}</L></Text>
          <Text numberOfLines={1} style={{ fontSize: 12, color: "rgba(255,255,255,.82)" }}><L>{p.line}</L></Text>
        </View>
      </Pressable>; })}
    </View>
  </View>;
}
