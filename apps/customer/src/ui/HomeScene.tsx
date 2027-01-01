// Home: the car in the live studio with one headline and one action, the Store and the Club to walk to, then the panes:
// stories, how the car is doing, services as materials, what protection does, the Club and the studio.
// Every value comes from the screen's live reads; an empty source hides its section.
import { Pressable, ScrollView, Text, View } from "react-native";
import { glassPane } from "@autodeck/ui/native";
import { stage } from "@autodeck/ui/tokens";
import { homeStage, type HomeAct, type HomeStep } from "../lib/home-stage";
import { paintOf } from "../lib/car-shots";
import type { HomeViewProps } from "./home-view";
import { AppBarView } from "./AppBarView";
import { CampaignSlot } from "./CampaignSlot";
import { CareMeters } from "./CareMeters";
import { InstallPrompt } from "./InstallPrompt";
import { HomeClub } from "./HomeClub";
import { ServiceMaterials } from "./ServiceMaterials";
import { PaintDemo } from "./services/PaintDemo";
import { NavIcon, type NavIconName } from "./NavIcon";
import { StudioFooterMockup } from "./StudioFooterMockup";
import { MoreLine, Panel, PanelRow, Section, panelBox } from "./floor";
import { besideCar } from "../lib/my-cars";
import { Scene, StageCard, StageWords } from "./stage";
import { AtPlace, useWorld } from "./use-world";
import { useWorldCar } from "./car-cut";
import { PLACES } from "../lib/world-space";
import { headFor, scrolledNow } from "../lib/world-state";

/** The scene on top. The page passes it to Screen, so it scrolls away under the floor. */
export function HomeStageScene({ p, gutter }: { p: HomeViewProps; gutter: number }) {
  const at = Math.max(0, p.cars.findIndex((c) => c.id === (p.activeCarId ?? p.cars[0]?.id)));
  const car = p.cars[at];
  const event = p.live && !p.live.idle ? p.live : null;
  const contact = (key: string) => p.quick?.find((q) => q.key === key)?.onPress;
  const s = homeStage({ hasCar: !!car, event, headline: p.headline ?? "", need: !!p.need, book: p.book?.label ?? null, shine: p.care?.find((c) => c.key === "shine") ?? null, directions: !!contact("map") });
  const acts: Record<HomeAct, () => void> = { event: event?.onPress ?? p.onBook, book: p.book?.onPress ?? p.onBook, services: p.onAllServices, message: p.onMessage, directions: contact("map") ?? p.onStudio, addCar: p.onAddCar };
  const action = (a: HomeStep | null, testID: string) => (a ? { label: a.label, onPress: acts[a.act], testID, ...(a.icon ? { icon: a.icon } : {}) } : null);
  const go = p.onSelectCar ? besideCar(p.cars, car?.id, p.onSelectCar) : undefined;
  useWorld({ spot: "home", park: "stage", dim: 0, light: s.picture === "dark" ? 0.55 : s.picture === "covered" ? 0.35 : 1 });
  useWorldCar(car?.look ?? null, car?.cut);
  const lead = { testID: "home-headline", title: s.title, sub: s.sub, main: action(s.main, "home-main"), other: action(s.other, "home-other") };
  return <Scene testID="home-scene" kind="show" gutter={gutter} onSide={go}
    bar={<AppBarView onBell={p.onBell} onBag={p.onStore} unread={p.unread} />}
    over={<>
      {car ? <Pressable testID="home-car-hero" accessibilityRole="button" accessibilityLabel={`Open ${car.title}`} onPress={() => p.onCar(car)} style={{ position: "absolute", left: "12%", right: "12%", top: "40%", height: "36%" }} /> : null}
      {p.onStore ? <Place at={PLACES.store} name="Store" onPress={p.onStore} /> : null}
      <Place at={PLACES.club} name="Club" onPress={p.onMembership} />
    </>}
    card={car ? <StageCard {...lead} /> : null}>
    {p.hello ? <Text testID="home-hello" numberOfLines={1} style={{ fontSize: 14, lineHeight: 20, color: stage.softOnNight }}>{p.hello}</Text> : null}
    {car ? <StageWords testID="home-car-name" title={car.title} /> : <StageWords {...lead} />}
    {car && go ? <Pressable testID="home-next-car" accessibilityRole="button" accessibilityLabel={`${car.title}, car ${at + 1} of ${p.cars.length}. Show the next car`} onPress={() => go(1)} style={{ alignSelf: "flex-start", minWidth: 44, minHeight: 32, justifyContent: "center" }}>
      <View style={{ flexDirection: "row", gap: 4 }}>{p.cars.map((c, n) => <View key={c.id} style={{ width: n === at ? 16 : 4, height: 4, borderRadius: 2, backgroundColor: n === at ? stage.onNight : stage.chipEdge }} />)}</View>
    </Pressable> : null}
  </Scene>;
}

/** A place in the hall, with its name over it. Touch it and the view goes there. */
function Place({ at, name, onPress }: { at: readonly [number, number, number]; name: string; onPress: () => void }) {
  return <AtPlace at={at} scroll={scrolledNow}>
    <Pressable testID={`place-${name.toLowerCase()}`} accessibilityRole="button" accessibilityLabel={`Go to the ${name}`} onPress={() => { headFor(name === "Club" ? "club" : "store"); onPress(); }} style={({ pressed }) => ({ position: "absolute", left: -44, top: -22, width: 88, height: 96, alignItems: "center", opacity: pressed ? 0.6 : 1 })}>
      <View style={{ height: 44, justifyContent: "center" }}><View style={{ height: 28, justifyContent: "center", paddingHorizontal: 8, borderRadius: 14, ...glassPane(true) }}><Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: stage.onNight }}>{name}</Text></View></View>
    </Pressable>
  </AtPlace>;
}

export function HomeScene({ p, gutter }: { p: HomeViewProps; gutter: number }) {
  const event = p.live && !p.live.idle ? p.live : null;
  const contacts: Array<{ key: string; label: string; icon: NavIconName; onPress: () => void }> = [...(p.quick ?? []), ...(p.social ?? []).map((s) => ({ key: s.key, label: s.icon === "channel" ? "Channel" : s.title, icon: s.icon, onPress: s.onPress }))];
  const press: Record<string, () => void> = { shine: p.book?.onPress ?? p.onBook, protection: () => p.onCategory("paint"), health: () => p.onCategory("garage") };
  const noHistory = !event && (!p.cars.length || (p.care?.every((c) => c.value === null) ?? true));
  return <>
    {p.clubToday}
    {p.banner ? <View style={{ gap: 16 }}>{p.banner}</View> : null}
    {p.stories ? <View style={{ marginHorizontal: -gutter }}>{p.stories(gutter)}</View> : null}

    {p.reminders.length ? <Panel testID="home-reminders">{p.reminders.slice(0, 2).map((r) => <PanelRow key={r.title} object={r.open ? "bookings" : r.tab === "protection" ? "ceramic" : "document"} title={r.title} sub={r.detail} word="See" tone={r.danger ? "danger" : undefined} onPress={r.open ?? (() => p.onReminders(r))} />)}</Panel> : null}

    {noHistory ? <Section name="Start with what you notice" testID="home-start">
      <Panel>
        <PanelRow object="wash" title="It gets dirty quickly" word="Choose" onPress={() => p.onCategory("washing")} />
        <PanelRow object="surface" title="The paint looks dull" word="Choose" onPress={() => p.onCategory("paint")} />
        <PanelRow object="tools" title="It feels or sounds wrong" word="Choose" onPress={() => p.onCategory("garage")} />
      </Panel>
    </Section> : p.care?.length && !event ? <CareMeters testID="home-care" care={p.care} onPress={(k) => press[k]?.()} /> : null}

    <Section name="Services" testID="home-services" side={<MoreLine label="See all" spoken="Explore every service" onPress={p.onAllServices} />}>
      <ServiceMaterials services={p.services} onCategory={p.onCategory} />
    </Section>

    <Section name="See what protection does" testID="home-demo">
      <PaintDemo paint={paintOf(p.cars.find((c) => c.id === p.activeCarId)?.colour ?? p.cars[0]?.colour)} onSee={() => p.onCategory("paint")} />
    </Section>

    <CampaignSlot campaign={p.campaign} />
    <HomeClub club={p.club} onOpen={p.onMembership} onUseWash={p.onUseWash} />

    {/* What owners say: real reviews only. */}
    {p.reviews && p.reviews.recent.length ? <Section name="What owners say" testID="home-reviews" side={p.reviews.average !== null ? <Text style={{ fontSize: 14, color: stage.soft }}>{`${p.reviews.average.toFixed(1)} of 5, ${p.reviews.count} review${p.reviews.count === 1 ? "" : "s"}`}</Text> : null}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ gap: 8, paddingHorizontal: gutter, paddingBottom: 16 }}>
        {p.reviews.recent.slice(0, 6).map((r, n) => <View key={n} style={{ ...panelBox, width: 220, padding: 16, gap: 8 }}>
          <View accessible accessibilityLabel={`${r.rating} of 5`} style={{ flexDirection: "row", gap: 4 }}>{[0, 1, 2, 3, 4].map((i) => <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i < r.rating ? stage.ember : stage.tube }} />)}</View>
          <Text numberOfLines={3} style={{ fontSize: 14, lineHeight: 20, color: stage.ink }}>{r.comment}</Text>
        </View>)}
      </ScrollView>
    </Section> : null}

    {p.onGift || p.onBuyCar ? <Panel testID="home-more">
      {p.onGift ? <PanelRow key="gift" object="gift" title="Gift a wash" sub="They get it on WhatsApp" word="Send" onPress={p.onGift} /> : null}
      {p.onBuyCar ? <PanelRow key="cars" object="garage" title="Buy or sell a car" sub={p.carsList?.length ? `${p.carsList.length} car${p.carsList.length === 1 ? "" : "s"} for sale now` : "Checked at the studio"} word="Open" onPress={p.onBuyCar} /> : null}
    </Panel> : null}

    <InstallPrompt closable />

    <View testID="home-studio" style={{ ...panelBox, overflow: "hidden" }}>
      <StudioFooterMockup rounded={false} />
      <Pressable accessibilityRole="button" accessibilityLabel={`The studio, ${p.studio.hours}${p.studio.openText ? ", " + p.studio.openText : ""}. Open the studio page`} onPress={p.onStudio} style={{ minHeight: 48, paddingHorizontal: 16, paddingTop: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, fontWeight: "600", color: stage.ink }}>AutoDeck Studio</Text>
        <Text numberOfLines={1} style={{ flexShrink: 0, fontSize: 14, fontWeight: "600", color: p.studio.open === false ? stage.danger : p.studio.openText ? stage.done : stage.soft }}>{p.studio.openText ? p.studio.openText.replace("Open now, until", "Open till") : p.studio.hours}</Text>
      </Pressable>
      {/* All five on one line. Icons only; the name is read out by screen readers. */}
      {contacts.length ? <View testID="home-studio-contacts" style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 8 }}>
        {contacts.map((b) => <Pressable key={b.key} accessibilityRole="button" accessibilityLabel={b.label} onPress={b.onPress} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: stage.silver, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
          <NavIcon cut={stage.silver} name={b.icon} size={24} color={stage.ink} />
        </Pressable>)}
      </View> : null}
    </View>
  </>;
}
