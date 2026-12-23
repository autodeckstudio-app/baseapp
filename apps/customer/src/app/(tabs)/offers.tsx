import { ExploreNext } from "../../ui/ExploreNext";
// Offers (phase 6 design): every live studio offer in one place, each with the action the studio chose.
// The Home banner shows only the newest one.
import { useCallback, useState } from "react";
import { Image, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { OfferView } from "@autodeck/core";
import { getOffers } from "../../lib/offer-service";
import { GiftsOffersHeader } from "../../ui/GiftsOffersHeader";
import { Button, Loading, Notice, Pane, Screen, T } from "../../ui/kit";

export function offerHref(o: Pick<OfferView, "link">): string | null {
  if (o.link.kind === "catalogue") return "/(tabs)/catalogue";
  if (o.link.kind === "membership") return "/(tabs)/membership";
  if (o.link.kind === "service" && o.link.serviceId) return `/(tabs)/book/${o.link.serviceId}`;
  return null;
}

const until = (iso: string) => `Until ${new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;

export default function OffersScreen() {
  const router = useRouter();
  const [offers, setOffers] = useState<OfferView[] | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(useCallback(() => {
    let alive = true;
    getOffers({ throwOnError: true }).then((o) => { if (alive) setOffers(o); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []));

  const header = <GiftsOffersHeader value="offers" />;
  if (failed && !offers) return <Screen appBar="Gifts and offers" header={header}><Notice title="Offers could not load" body="Check your connection and open this page again." /></Screen>;
  if (!offers) return <Loading />;
  if (!offers.length) return <Screen appBar="Gifts and offers" header={header}><Notice title="No offers right now" body="New offers show here and on Home." /><ExploreNext to={["services", "club"]} /></Screen>;

  return (
    <Screen appBar="Gifts and offers" header={header}>
      {offers.map((o) => {
        const href = offerHref(o);
        return (
          <Pane key={o.id} pad="gap">
            {/* Shown whole, never cropped (owner rule). */}
            <Image source={{ uri: o.url }} accessibilityLabel={o.headline} resizeMode="contain" style={{ width: "100%", height: 180, borderRadius: 16 }} />
            <T role="heading">{o.headline}</T>
            {o.body ? <T tone="secondary">{o.body}</T> : null}
            <T role="caption" tone="tertiary">{until(o.endsAt)}</T>
            {href ? <Button kind="quiet" label={o.cta || "See more"} onPress={() => router.navigate(href as never)} /> : null}
          </Pane>
        );
      })}
      <ExploreNext to={["services", "club"]} />
    </Screen>
  );
}
