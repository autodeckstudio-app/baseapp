// Home (Customer design, Dec 2026): the car in the studio with one headline and one action, then the silver floor:
// stories, how the car is doing, services as materials, what protection does, the Club and the studio.
// Every value comes from the screen's live reads; an empty source hides its section.
import { useState } from "react";
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import { homeStage, type HomeAct, type HomeStep } from "../lib/home-stage";
import { workShot, paintOf } from "../lib/car-shots";
import type { HomeViewProps } from "./home-view";
import { AppBarView } from "./AppBarView";
import { CampaignSlot } from "./CampaignSlot";
import { CareMeters } from "./CareMeters";
import { CarInDark, CarStage, CarTags } from "./CarStage";
import { HomeClub } from "./HomeClub";
import { ServiceMaterials } from "./ServiceMaterials";
import { PaintDemo } from "./services/PaintDemo";
import { NavIcon, type NavIconName } from "./NavIcon";
import { StudioFooterMockup } from "./StudioFooterMockup";
import { MoreLine, Panel, PanelRow, Section, panelBox } from "./floor";
import { besideCar } from "../lib/my-cars";
import { Scene, ScenePhoto, StageWords } from "./stage";
import { L } from "../lib/i18n";

/** The scene on top. The page passes it to Screen, so it scrolls away under the floor. */
export function HomeStageScene({ p, gutter }: { p: HomeViewProps; gutter: number }) {
  const [lit, setLit] = useState(false);
  const at = Math.max(0, p.cars.findIndex((c) => c.id === (p.activeCarId ?? p.cars[0]?.id)));
  const car = p.cars[at];
  const event = p.live && !p.live.idle ? p.live : null;
  const contact = (key: string) => p.quick?.find((q) => q.key === key)?.onPress;
  const s = homeStage({ hasCar: !!car, event, headline: p.headline ?? "", need: !!p.need, book: p.book?.label ?? null, shine: p.care?.find((c) => c.key === "shine") ?? null, directions: !!contact("map") });
  const acts: Record<HomeAct, () => void> = { event: event?.onPress ?? p.onBook, book: p.book?.onPress ?? p.onBook, services: p.onAllServices, message: p.onMessage, directions: contact("map") ?? p.onStudio, addCar: p.onAddCar };
  const action = (a: HomeStep | null, testID: string) => (a ? { label: a.label, onPress: acts[a.act], testID, ...(a.icon ? { icon: a.icon } : {}) } : null);
  const look = car?.look ?? "punch-blue";
  const go = p.onSelectCar ? besideCar(p.cars, car?.id, p.onSelectCar) : undefined;
  return <Scene testID="home-scene" kind={s.picture === "dark" ? "low" : "show"} gutter={gutter} onSide={go}
    bar={<AppBarView onBell={p.onBell} onBag={p.onStore} unread={p.unread} />}
    back={s.picture === "dark" ? <CarInDark look={look} cut={car?.cut} /> : <CarStage key={`${car?.id}:${s.picture}`} look={look} cut={car?.cut} covered={s.picture === "covered"} onLit={() => setLit(true)} />}
    over={car && s.picture !== "dark" ? <>
      <Pressable testID="home-car-hero" accessibilityRole="button" accessibilityLabel={`Open ${car.title}`} onPress={() => p.onCar(car)} style={{ position: "absolute", left: 0, right: 0, top: "26%", height: "34%" }} />
      {s.tags && !car.cut ? <CarTags look={look} on={lit} onPart={p.onCategory} /> : null}
    </> : null}>
    {car && go ? <Pressable testID="home-next-car" accessibilityRole="button" accessibilityLabel={`${car.title}, car ${at + 1} of ${p.cars.length}. Show the next car`} onPress={() => go(1)} style={{ alignSelf: "flex-start", minHeight: 44, justifyContent: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "600", color: stage.softOnNight }}>{car.title}</Text>
        <View style={{ flexDirection: "row", gap: 4 }}>{p.cars.map((c, n) => <View key={c.id} style={{ width: n === at ? 14 : 5, height: 5, borderRadius: 3, backgroundColor: n === at ? stage.onNight : stage.chipEdge }} />)}</View>
      </View>
    </Pressable> : null}
    <StageWords testID="home-headline" title={car && !event && !go && !p.need ? car.title : s.title} sub={s.sub ?? (car && !event && !go && !p.need ? car.colour ?? null : null)} main={action(s.main, "home-main")} other={action(s.other, "home-other")} />
  </Scene>;
}

const concerns = [
  { label: "Dirty glass", shot: "glass", key: "washing", hint: "Wash & care" },
  { label: "Dull paint", shot: "paint", key: "paint", hint: "Protection" },
  { label: "Odd noise", shot: "wheel", key: "garage", hint: "Repair" },
] as const;

function QuickCare({ p }: { p: HomeViewProps }) {
  const active = p.cars.find(c => c.id === p.activeCarId) ?? p.cars[0];
  const { width, fontScale } = useWindowDimensions();
  const stack = width < 350 || fontScale > 1.15;
  return <View testID="home-start" style={{ flexDirection: stack ? "column" : "row", gap: 8 }}>
    {concerns.map(c => (
      <Pressable key={c.key} accessibilityRole="button" accessibilityLabel={c.label} accessibilityHint={c.hint}
        onPress={() => p.onCategory(c.key)} style={({ pressed }) => ({
          ...(stack ? {} : { flex: 1 }), minWidth: 0, minHeight: stack ? 72 : 96,
          justifyContent: "flex-end", overflow: "hidden", backgroundColor: stage.panel, borderRadius: 16,
          borderWidth: 1, borderColor: pressed ? stage.ember : stage.fieldEdge,
        })}>
        <ScenePhoto src={workShot(active?.look ?? "punch-blue", c.shot)} position="50% 50%" fade={false} />
        <View pointerEvents="none" style={{ padding: 8, paddingTop: 16, ...(Platform.OS === "web"
          ? { backgroundImage: "linear-gradient(transparent,rgba(6,8,11,.94) 55%)" } as object
          : { backgroundColor: stage.night }) }}>
          <Text style={{ textAlign: "center", fontSize: 14, lineHeight: 20, fontWeight: "600", color: stage.onNight }}><L>{c.label}</L></Text>
        </View>
      </Pressable>
    ))}
  </View>;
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

    {noHistory ? <QuickCare p={p} /> : p.care?.length && !event ? <CareMeters testID="home-care" care={p.care} onPress={(k) => press[k]?.()} /> : null}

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
