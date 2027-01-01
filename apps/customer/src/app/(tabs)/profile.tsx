import { View } from "react-native";
import { stage } from "@autodeck/ui/tokens";
// You: the Club first, then who you are and one list of everything that is yours. Every row opens its own page.
import { useCallback, useEffect, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import type { Membership } from "@autodeck/core";
import { STORE_RELEASE_ENABLED } from "../../lib/release-gates";
import { youCounts, youLine, type YouCounts } from "../../lib/you-counts";
import { getMyBookings } from "../../lib/booking-service";
import { listenToMyMemberships } from "../../lib/home-service";
import { cardState } from "../../lib/membership-view";
import { todayInIndia } from "../../lib/membership-wash";
import { listOwnerKey } from "../../lib/owner-key";
import { useAuth } from "../../hooks/useAuth";
import { ProfileHero } from "../../ui/ProfileHero";
import { InstallPrompt } from "../../ui/InstallPrompt";
import { NameForm } from "../../ui/NameForm";
import { LegalLinks } from "../../ui/LegalLinks";
import { ObjectScene } from "../../ui/ObjectScene";
import { Panel, PanelRow, Section } from "../../ui/floor";
import { StageWords } from "../../ui/stage";
import { Loading, Screen } from "../../ui/kit";

export default function YouScreen() {
  const auth = useAuth();
  const router = useRouter();
  const owner = listOwnerKey(auth);
  const ownerId = auth.status === "ready" && owner ? owner.key : null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  const key = `${tenantId}:${ownerId}`;
  // Both are extras: hidden until they load, and they stay hidden if they cannot (offline).
  const [counts, setCounts] = useState<{ key: string; counts: YouCounts } | null>(null);
  const [plan, setPlan] = useState<{ key: string; plan: Membership | null } | null>(null);
  const [naming, setNaming] = useState(false);
  // Leaving the page closes the name form.
  useFocusEffect(useCallback(() => () => setNaming(false), []));
  useEffect(() => {
    if (!ownerId || !tenantId) return;
    let active = true;
    getMyBookings(ownerId, tenantId).then((b) => { if (active) setCounts({ key, counts: youCounts(b) }); }).catch(() => {});
    const stop = listenToMyMemberships(tenantId, ownerId, (rows) => { if (active) setPlan({ key, plan: rows.find((m) => m.status === "active") ?? null }); }, () => undefined);
    return () => { active = false; stop(); };
  }, [ownerId, tenantId, key]);

  if (auth.status !== "ready") return <Loading tab />;
  const mine = plan?.key === key ? plan.plan : null;
  const washes = mine ? cardState(mine, todayInIndia()) : null;
  const go = (path: string) => () => router.navigate(path as never);
  return (
    <Screen tab appBar="You" scene={({ bar, gutter }) => <ObjectScene picture="club" bar={bar} gutter={gutter} testID="you-scene">{null}</ObjectScene>}>
      <ProfileHero
        photoScope={JSON.stringify([auth.user.uid, auth.customerDocId, tenantId])}
        name={auth.user.displayName ?? "AutoDeck member"}
        photoUrl={auth.user.photoURL ?? auth.user.providerData?.find((p) => p.providerId === "google.com")?.photoURL ?? null}
        email={auth.user.email}
        onEdit={() => setNaming(true)}
      />
      {naming ? <NameForm key={key} onDone={() => setNaming(false)} /> : null}
      <View style={{ backgroundColor: stage.night, padding: 16, borderRadius: 18 }}>
        <StageWords title="AutoDeck Club" sub={washes ? `${washes.left} of ${washes.total} washes left` : "Washes, looked after for you"} main={{ label: mine ? "See your plan" : "See the Club", onPress: go("/(tabs)/membership") }} />
      </View>
      <Section name="Yours">
        <Panel>
          <PanelRow testID="you-bills" object="bookings" title="Bills and past visits" sub={counts?.key === key ? youLine(counts.counts) : null} word="Open" onPress={go("/(tabs)/garage/history")} />
          <PanelRow testID="you-quotes" object="document" title="Prices you asked for" word="Open" onPress={go("/(tabs)/quotes")} />
          <PanelRow testID="you-licence" object="club" title="Driving licence" sub="Private photo for the studio" word="Open" onPress={go("/(tabs)/licence")} />
          <PanelRow testID="you-gifts" object="gift" title="Gifts and offers" sub="Give a clean car" word="Open" onPress={go("/(tabs)/gifts")} />
          {STORE_RELEASE_ENABLED ? <PanelRow testID="you-store" object="wash" title="Store" sub="The studio shelf and your orders" word="Open" onPress={go("/(tabs)/store")} /> : null}
          <PanelRow testID="you-cars" object="garage" title="Buy and sell cars" sub="Checked by the studio" word="Open" onPress={go("/(tabs)/cars")} />
          <PanelRow testID="you-help" object="surface" title="Help" sub="A person replies" word="Open" onPress={go("/(tabs)/help")} />
          <PanelRow testID="you-settings" object="tools" title="Settings" sub="Alerts, sign out" word="Open" onPress={go("/(tabs)/settings")} />
        </Panel>
      </Section>
      <InstallPrompt />
      <LegalLinks />
    </Screen>
  );
}
