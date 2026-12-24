// What the studio has on right now. The picture is shown whole, never cropped (owner rule). Nothing on: nothing shown.
import { useCallback, useState } from "react";
import { Image, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { OfferView } from "@autodeck/core";
import { getOffers } from "../lib/offer-service";
import { Panel, PanelRow, Section } from "./floor";

export function offerHref(o: Pick<OfferView, "link">): string | null {
  if (o.link.kind === "catalogue") return "/(tabs)/catalogue";
  if (o.link.kind === "membership") return "/(tabs)/membership";
  if (o.link.kind === "service" && o.link.serviceId) return `/(tabs)/book/${o.link.serviceId}`;
  return null;
}
const until = (iso: string) => `Until ${new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;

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
      return <Panel key={o.id}>
        <View style={{ paddingTop: 12 }}><Image source={{ uri: o.url }} accessibilityLabel={o.headline} resizeMode="contain" style={{ width: "100%", height: 150, borderRadius: 12 }} /></View>
        <PanelRow title={o.headline} sub={[o.body, until(o.endsAt)].filter(Boolean).join(". ")} {...(href ? { word: o.cta || "See more", onPress: () => router.navigate(href as never) } : {})} />
      </Panel>;
    })}
  </Section>;
}
