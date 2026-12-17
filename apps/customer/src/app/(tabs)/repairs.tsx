// Garage (phase 4 design): repairs and check-ups for any car. The check-up is
// the paid inspection; everything else is quoted before any work starts.
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { Booking, Service } from "@autodeck/core";
import { useAuth } from "../../hooks/useAuth";
import { getServiceCatalogue } from "../../lib/catalogue-service";
import { getMyBookings } from "../../lib/booking-service";
import { listOwnerKey } from "../../lib/owner-key";
import { waitingStudioQuotes } from "../../lib/waiting-studio-quotes";
import { servicePriceText } from "../../lib/vehicle-size";
import { checkupService, fixedGarageServices } from "../../lib/garage-page";
import { Button, Kicker, Loading, Notice, PageHeader, Pane, Row, Screen, T } from "../../ui/kit";

export default function GarageScreen() {
  const router = useRouter();
  const auth = useAuth();
  const [services, setServices] = useState<Service[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [waiting, setWaiting] = useState<Booking[]>([]);
  const owner = listOwnerKey(auth);
  const ownerId = auth.status === "ready" && owner ? owner.key : null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;

  useEffect(() => {
    let alive = true;
    getServiceCatalogue().then((s) => { if (alive) setServices(s); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  useFocusEffect(useCallback(() => {
    if (!ownerId || !tenantId) return undefined;
    let alive = true;
    getMyBookings(ownerId, tenantId).then((b) => { if (alive) setWaiting(waitingStudioQuotes(b)); }, () => { if (alive) setWaiting([]); });
    return () => { alive = false; };
  }, [ownerId, tenantId]));

  const header = <PageHeader title="Garage" sub="Repairs and check-ups for any car." />;
  if (failed) return <Screen appBar="Garage" header={header}><Notice title="Garage prices could not load" body="Check your connection and open this page again." /></Screen>;
  if (!services) return <Loading />;
  const checkup = checkupService(services);
  const fixed = fixedGarageServices(services);
  const price = (s: Service) => servicePriceText(s, null, {}) ?? "";
  const quotes = waiting.length;

  return (
    <Screen appBar="Garage" header={header}>
      <View style={{ gap: 12 }}>
        <T role="heading">Something feels off? Bring it in.</T>
        <T tone="secondary">We check it and send a quote before any work.</T>
        {checkup ? (
          <Button label={`Book a check-up · ${price(checkup)}`} style={{ alignSelf: "stretch" }} onPress={() => router.push({ pathname: "/(tabs)/checkup", params: { serviceId: checkup.id } })} />
        ) : (
          <Button label="Ask the studio" style={{ alignSelf: "stretch" }} onPress={() => router.push({ pathname: "/(tabs)/help", params: { service: "Garage check-up" } })} />
        )}
      </View>
      {fixed.length ? (
        <View style={{ gap: 8 }}>
          <Kicker>Fixed price</Kicker>
          <Pane pad="gap">
            {fixed.map((s, i) => (
              <Row key={s.id} title={s.name} detail={price(s)} detailTone="secondary" last={i === fixed.length - 1} onPress={() => router.push({ pathname: "/(tabs)/catalogue/[id]", params: { id: s.id } })} />
            ))}
          </Pane>
        </View>
      ) : null}
      <View style={{ gap: 8 }}>
        <Kicker>Your quotes</Kicker>
        <Pane pad="gap">
          <Row
            title={quotes ? `${quotes} ${quotes === 1 ? "quote needs" : "quotes need"} you` : "Your quotes"}
            detail={quotes ? "Say yes or no, then pick a day" : "Quotes from the garage appear here"}
            onPress={() => router.navigate("/(tabs)/quotes")}
          />
          <Row title="Service history" detail="Every visit and bill" last onPress={() => router.navigate("/(tabs)/bookings")} />
        </Pane>
      </View>
      <Button kind="quiet" label="All garage services" onPress={() => router.navigate({ pathname: "/(tabs)/catalogue", params: { home: "garage" } })} />
    </Screen>
  );
}
