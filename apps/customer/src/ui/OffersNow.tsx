// What the studio has on right now. The picture is shown whole, never cropped (owner rule), and touches the card's
// edges: a wide picture fills the top, a tall or square one stands on the left with the words beside it. Nothing on:
// nothing shown.
import { useCallback, useEffect, useState } from "react";
import { Image, Pressable, Text, View, type ViewStyle } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { OfferView } from "@autodeck/core";
import { getOffers } from "../lib/offer-service";
import { Panel, PanelRow, Section, panelBox } from "./floor";
import { stage } from "@autodeck/ui/tokens";

export function offerHref(o: Pick<OfferView, "link">): string | null {
  if (o.link.kind === "catalogue") return "/(tabs)/catalogue";
  if (o.link.kind === "membership") return "/(tabs)/membership";
  if (o.link.kind === "service" && o.link.serviceId) return `/(tabs)/book/${o.link.serviceId}`;
  return null;
}
const until = (iso: string) => `Until ${new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;

/** Below this shape (width over height) a full-width picture would push the page down, so it stands beside the words. */
const WIDE = 1.3;

function OfferCard({ offer: o, onPress }: { offer: OfferView; onPress: (() => void) | null }) {
  // Width over height: null while it loads, 0 when the picture cannot be read (the words still show).
  const [shape, setShape] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    setShape(null);
    Image.getSize(o.url, (w, h) => { if (alive) setShape(w > 0 && h > 0 ? w / h : 0); }, () => { if (alive) setShape(0); });
    return () => { alive = false; };
  }, [o.url]);
  const beside = shape !== null && shape > 0 && shape < WIDE;
  const sub = [o.body, until(o.endsAt)].filter(Boolean).join(". ");
  const word = onPress ? <Text style={{ fontSize: 13, fontWeight: "500", color: stage.word, flexShrink: 0 }}>{o.cta || "See more"}</Text> : null;
  const box: ViewStyle = { ...panelBox, overflow: "hidden", flexDirection: beside ? "row" : "column" };
  const inside = <>
    {shape === 0 ? null : <View style={{ backgroundColor: stage.line, ...(beside ? { width: 116 } : { width: "100%" }), aspectRatio: shape ?? 16 / 9 }}>
      {shape ? <Image source={{ uri: o.url }} accessibilityLabel={o.headline} resizeMode="contain" style={{ width: "100%", height: "100%" }} /> : null}
    </View>}
    <View style={{ minWidth: 0, padding: 12, ...(beside ? { flex: 1, justifyContent: "center", gap: 10 } : { flexDirection: "row", alignItems: "center", gap: 11 }) }}>
      <View style={{ minWidth: 0, gap: 1, ...(beside ? null : { flex: 1 }) }}>
        <Text style={{ fontSize: 14, lineHeight: 19, fontWeight: "500", color: stage.ink }}>{o.headline}</Text>
        <Text style={{ fontSize: 12, lineHeight: 16, color: stage.soft }}>{sub}</Text>
      </View>
      {word}
    </View>
  </>;
  if (!onPress) return <View style={box}>{inside}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${o.headline}, ${sub}`} onPress={onPress} style={({ pressed }) => ({ ...box, opacity: pressed ? 0.65 : 1 })}>{inside}</Pressable>;
}

export function OffersNow() {
  const router = useRouter();
  const [offers, setOffers] = useState<OfferView[]>([]), [failed, setFailed] = useState(false), [tries, setTries] = useState(0);
  useFocusEffect(useCallback(() => {
    let alive = true;
    getOffers({ throwOnError: true }).then((o) => { if (alive) { setOffers(o); setFailed(false); } }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [tries]));
  if (failed && !offers.length) return <Panel><PanelRow object="gift" title="Offers could not load" sub="Check your connection" word="Try again" onPress={() => setTries((n) => n + 1)} /></Panel>;
  if (!offers.length) return null;
  return <Section name="On right now" testID="offers-now" gap={10}>
    {offers.map((o) => {
      const href = offerHref(o);
      return <OfferCard key={o.id} offer={o} onPress={href ? () => router.navigate(href as never) : null} />;
    })}
  </Section>;
}
