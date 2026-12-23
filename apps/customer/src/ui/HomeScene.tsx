// Home, phase 1 design (Dec 2026): one big line about the car, the car itself,
// one black button, then care status, services, Club, the studio and extras.
// Every value comes from the screen's live reads; an empty source hides its section.
import { L } from "../lib/i18n";
import { Image, Platform, Pressable, ScrollView, Text, View, type ImageSourcePropType, type ViewStyle } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { layout } from "@autodeck/ui/theme";
import { useWindowDimensions } from "react-native";
import { SERVICE_HOMES } from "@autodeck/core";
import { pickIdleNudge, type HomeCar, type HomeViewProps } from "./HomeView";
import { CampaignSlot } from "./CampaignSlot";
import { CarThumb } from "./CarThumb";
import { CategoryCarImage } from "./CategoryCarImage";
import { StudioFooterMockup } from "./StudioFooterMockup";
import { AppBarView } from "./AppBarView";
import { tabTitle } from "./TabHead";
import { FloatingObject } from "./FloatingObject";
import { HomeClub } from "./HomeClub";
import { HomeMore } from "./HomeMore";
import { HomeServices } from "./HomeServices";
import { HomeRing } from "./HomeRing";
import { NavIcon, type NavIconName } from "./NavIcon";
import { cardBox } from "../lib/metrics";
import { formatPlate } from "./kit";

const ORANGE = "#E5640F";
const LINK = "#C2560C";
const GREEN = "#2FA84F";
const web = Platform.OS === "web";
const display = { fontWeight: "800" as const, letterSpacing: -0.5 };
const grad = (css: string, fallback: string): ViewStyle => (web ? ({ backgroundImage: css } as ViewStyle) : { backgroundColor: fallback });

/** Home rhythm: the same gap before every section, and the same gap from a title to what it names. */
const SECTION_GAP = 24;
const HEAD_GAP = 10;
void SERVICE_HOMES;

/** Same side gutter as Screen, so rails can run edge to edge. */
function useGutter() { const { width } = useWindowDimensions(); return width < 360 ? layout.screenInsetCompact : layout.screenInset; }

function SectionHead({ title, link, onPress }: { title: string; link?: string; onPress?: () => void }) {
  const { colors } = useExperienceTheme();
  const G = useGutter();
  return <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: G }}>
    <Text accessibilityRole="header" style={{ ...display, fontSize: 17, color: colors.textPrimary }}><L>{title}</L></Text>
    {link && onPress ? <Pressable accessibilityRole="button" accessibilityLabel={link} onPress={onPress} style={{ minHeight: 44, marginVertical: -8, justifyContent: "center" }}><Text style={{ fontSize: 14, fontWeight: "600", color: LINK }}><L>{link}</L></Text></Pressable> : null}
  </View>;
}

function CarHero({ p }: { p: HomeViewProps }) {
  const { colors } = useExperienceTheme();
  const i = Math.max(0, p.cars.findIndex((c) => c.id === (p.activeCarId ?? p.cars[0]?.id)));
  const car: HomeCar | undefined = p.cars[i];
  if (!car) {
    return <Pressable testID="home-add-car" accessibilityRole="button" accessibilityLabel="Add a car" onPress={p.onAddCar} style={{ height: 168, borderRadius: 16, overflow: "hidden", backgroundColor: "#1C1C1E", alignItems: "center", justifyContent: "center", gap: 10 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(255,255,255,.14)", alignItems: "center", justifyContent: "center" }}><NavIcon name="garage" cut="#1C1C1E" color="#FFFFFF" size={26} /></View>
      <Text style={{ ...display, fontSize: 20, color: "#FFFFFF" }}><L>Add your car</L></Text>
      <Text style={{ fontSize: 14, color: "rgba(255,255,255,.75)" }}><L>Book, track and keep its papers here</L></Text>
    </Pressable>;
  }
  const go = (n: number) => { const next = p.cars[(n + p.cars.length) % p.cars.length]; if (next && p.onSelectCar) p.onSelectCar(next.id); };
  return <View testID="home-car-hero" accessible={false} style={{ height: 200, borderRadius: 16, overflow: "hidden", backgroundColor: "#1C1C1E", ...(web ? ({ boxShadow: "0 8px 20px rgba(0,0,0,.10)" } as ViewStyle) : {}) }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${car.title}`} onPress={() => p.onCar(car)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      accessibilityActions={p.cars.length > 1 ? [{ name: "increment", label: "Next car" }, { name: "decrement", label: "Previous car" }] : undefined}
      onAccessibilityAction={(e) => go(i + (e.nativeEvent.actionName === "increment" ? 1 : -1))}>
      {car.hasPhoto ? <CarThumb car={car.vehicle as never} height={200} radius={0} /> : <CategoryCarImage category={car.category ?? null} height={200} captionTop={48} />}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, ...grad("linear-gradient(180deg, rgba(0,0,0,.25) 0%, rgba(0,0,0,0) 28%, rgba(0,0,0,0) 55%, rgba(0,0,0,.72) 100%)", "rgba(0,0,0,.25)") }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 14, right: 14, bottom: 12 }}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ ...display, fontSize: 22, color: "#FFFFFF" }}>{car.title}</Text>
        {car.sub ? <Text style={{ fontSize: 14, color: "rgba(255,255,255,.85)" }}>{car.sub}</Text> : null}
      </View>
    </Pressable>
    <View pointerEvents="box-none" style={{ position: "absolute", top: 12, left: 12, right: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <View pointerEvents="none" style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: "rgba(255,255,255,.92)" }}><Text style={{ fontSize: 13, fontWeight: "600", letterSpacing: 1, color: "#111113" }}>{formatPlate(car.plate)}</Text></View>
      {p.cars.length > 1 && p.onSelectCar ? <Pressable accessibilityRole="button" accessibilityLabel={`Car ${i + 1} of ${p.cars.length}. Show the next car`} onPress={() => go(i + 1)} style={{ minHeight: 44, justifyContent: "center" }}>
        <View style={{ flexDirection: "row", gap: 6, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "rgba(255,255,255,.2)", ...(web ? ({ backdropFilter: "blur(16px)" } as ViewStyle) : {}) }}>
          {p.cars.map((c, n) => <View key={c.id} style={{ width: n === i ? 16 : 6, height: 6, borderRadius: 4, backgroundColor: n === i ? "#FFFFFF" : "rgba(255,255,255,.5)" }} />)}
        </View>
      </Pressable> : null}
    </View>
  </View>;
}

export function HomeScene({ p }: { p: HomeViewProps }) {
  const { name, colors } = useExperienceTheme();
  const G = useGutter();
  const light = name === "light";
  const card: ViewStyle = cardBox(colors);
  const muted = colors.textSecondary;
  const event = p.live && !p.live.idle ? p.live : null;
  const nudge = event ? null : pickIdleNudge({ reminder: p.reminders[0] ?? null, need: null, rebook: null, onReminder: p.onReminders });
  const action = event ? (event.kicker === "Needs your OK" ? "Review" : ["Next visit", "Payment due", "Still to pay"].includes(event.kicker) ? "View" : "Track") : nudge?.cta ?? null;
  const actionPress = event?.onPress ?? nudge?.onPress ?? p.onBook;
  const book = p.book ?? null;
  const contacts: Array<{ key: string; label: string; icon: NavIconName; onPress: () => void }> = [...(p.quick ?? []), ...(p.social ?? []).map((s) => ({ key: s.key, label: s.icon === "channel" ? "Channel" : s.title, icon: s.icon, onPress: s.onPress }))];
  const ringColor = (t: string) => (t === "good" ? GREEN : t === "accent" ? ORANGE : colors.borderSubtle);

  return <View testID="home-scene" style={{ gap: SECTION_GAP, marginHorizontal: -G }}>
    {/* The same top bar as every other page. Profile lives in the bottom bar. */}
    <View style={{ paddingHorizontal: G }}><AppBarView title="Home" onBell={p.onBell} unread={p.unread} /></View>

    {/* Greeting and the one line that matters. */}
    <View style={{ paddingHorizontal: G, marginTop: -12 }}>
      <Text testID="home-greeting" style={{ fontSize: 14, lineHeight: 19, color: muted }}>{p.greeting}</Text>
      <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ ...tabTitle, color: colors.textPrimary }}>{p.headline ?? p.greeting}</Text>
    </View>

    {p.stories ? p.stories(G) : null}

    {/* The car, then one action. */}
    <View style={{ gap: 12, paddingHorizontal: G }}>
      {event || nudge ? <Pressable testID="home-state-dock" accessibilityRole="button" accessibilityLabel={action ?? "Open"} onPress={actionPress} style={{ ...card, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 12 }}>
        {event && p.progress !== null ? <HomeRing value={p.progress / 100} color={ORANGE} track={colors.borderSubtle} size={36} stroke={4} ink={colors.textPrimary} muted={colors.textTertiary} /> : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: event ? ORANGE : colors.danger }} />}
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: "600", color: colors.textPrimary }}><L>{event?.title ?? nudge?.title ?? ""}</L></Text>
          {/* One line: when it is ready, else the detail. */}
          {event?.ready || event?.detail || nudge?.detail ? <Text numberOfLines={1} style={{ fontSize: 13, color: muted }}>{event?.ready ? `Ready by ${event.ready}` : event?.detail ?? nudge?.detail}</Text> : null}
        </View>
        <Text style={{ fontSize: 14, fontWeight: "600", color: LINK }}><L>{action ?? ""}</L></Text>
      </Pressable> : null}
      <CarHero p={p} />
      {book && p.cars.length > 0 ? <Pressable testID="home-book" accessibilityRole="button" accessibilityLabel={book.label} onPress={book.onPress} style={({ pressed }) => ({ minHeight: 46, borderRadius: 24, backgroundColor: "#111113", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
        <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "600" }}>{book.label}</Text>
      </Pressable> : null}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        {p.studio.openText ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: p.studio.open === false ? colors.danger : GREEN }} /><Text numberOfLines={1} style={{ fontSize: 13, color: colors.textSecondary }}>Studio: {p.studio.openText.replace(/^Open now, /, "open ")}</Text></View> : <View />}
        <Pressable accessibilityRole="button" accessibilityLabel="All services" onPress={p.onAllServices} style={{ minHeight: 44, marginVertical: -12, justifyContent: "center" }}><Text style={{ fontSize: 14, fontWeight: "600", color: LINK }}><L>All services</L></Text></Pressable>
      </View>
    </View>

    {p.banner ? <View style={{ paddingHorizontal: G, gap: 12 }}>{p.banner}</View> : null}

    {/* Care status: three rings from the car's own records. */}
    {p.care?.length && p.cars.length ? <View testID="home-care" style={{ gap: HEAD_GAP }}>
      <SectionHead title="Care status" link="Details" onPress={p.onReminders} />
      <View style={{ ...card, marginHorizontal: G, flexDirection: "row", paddingVertical: 10 }}>
        {p.care.map((c, i) => <View key={c.key} accessible accessibilityLabel={`${c.label}: ${c.detail}`} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 4, borderLeftWidth: i ? 1 : 0, borderLeftColor: colors.borderSubtle }}>
          <HomeRing size={20} stroke={3} value={c.value} color={ringColor(c.tone)} track={light ? "#F1F1F4" : colors.borderSubtle} shield={c.key === "protection" && c.value === null} ink={colors.textPrimary} muted={colors.textTertiary} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, fontWeight: "600", color: colors.textPrimary }}><L>{c.label}</L></Text>
            <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: muted }}>{c.detail}</Text>
          </View>
        </View>)}
      </View>
    </View> : null}

    {/* Services: five small tiles and the full list, two even rows. */}
    <View style={{ gap: HEAD_GAP }}>
      <SectionHead title="Services" />
      <View style={{ paddingHorizontal: G }}><HomeServices services={p.services} onCategory={p.onCategory} onAll={p.onAllServices} /></View>
    </View>

    {/* Club. */}
    <View style={{ paddingHorizontal: G }}>
      <HomeClub club={p.club} onOpen={p.onMembership} onUseWash={p.onUseWash} />
    </View>

    <CampaignSlot campaign={p.campaign} />

    {/* What owners say: real reviews only. */}
    {p.reviews && p.reviews.recent.length ? <View testID="home-reviews" style={{ gap: HEAD_GAP }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: G }}>
        <Text accessibilityRole="header" style={{ ...display, fontSize: 17, color: colors.textPrimary }}><L>What owners say</L></Text>
        {p.reviews.average !== null ? <Text style={{ fontSize: 14, color: muted }}>{`${p.reviews.average.toFixed(1)} of 5 \u00b7 ${p.reviews.count} review${p.reviews.count === 1 ? "" : "s"}`}</Text> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: G }}>
        {p.reviews.recent.slice(0, 6).map((r, n) => <View key={n} style={{ ...card, width: 240, padding: 14, gap: 8 }}>
          <View accessible accessibilityLabel={`${r.rating} of 5`} style={{ flexDirection: "row", gap: 4 }}>{[0, 1, 2, 3, 4].map((s) => <View key={s} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s < r.rating ? ORANGE : colors.borderSubtle }} />)}</View>
          <Text numberOfLines={3} style={{ fontSize: 13, lineHeight: 18, color: colors.textPrimary }}>{r.comment}</Text>
        </View>)}
      </ScrollView>
    </View> : null}

    {/* The studio. */}
    <View style={{ paddingHorizontal: G }}>
      <View style={{ ...card, overflow: "hidden" }}>
        <StudioFooterMockup />
        <View style={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12, gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`The studio, ${p.studio.hours}${p.studio.openText ? ", " + p.studio.openText : ""}. Open the studio page`} onPress={p.onStudio} style={{ gap: 4, minHeight: 44 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}><Text numberOfLines={1} style={{ ...display, flexShrink: 1, fontSize: 16, letterSpacing: -0.6, color: colors.textPrimary }}>AutoDeck Studio</Text>
            {p.studio.openText ? <View style={{ flexShrink: 0, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12, backgroundColor: p.studio.open === false ? "#FDECEC" : "#E8F6EC" }}><Text style={{ fontSize: 12, fontWeight: "600", color: p.studio.open === false ? "#B42318" : "#1E7A3A" }}>{p.studio.openText.replace("Open now, until", "Open till")}</Text></View> : null}</View>
            <Text style={{ fontSize: 13, color: muted }}>{p.studio.hours}</Text>
          </Pressable>
          {/* All five on one line. Icons only; the name is read out by screen readers. */}
          {contacts.length ? <View testID="home-studio-contacts" style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {contacts.map((b) => <Pressable key={b.key} accessibilityRole="button" accessibilityLabel={b.label} onPress={b.onPress} style={({ pressed }) => ({ width: 44, height: 44, minHeight: 44, borderRadius: 22, backgroundColor: light ? "#F1F1F4" : colors.canvas, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
              <NavIcon cut={light ? "#F1F1F4" : colors.canvas} name={b.icon} size={18} color={colors.textPrimary} />
            </Pressable>)}
          </View> : null}
        </View>
      </View>
    </View>

    {/* Gift a wash, and buy or sell a car. */}
    <HomeMore onGift={p.onGift} onBuyCar={p.onBuyCar} onSellCar={p.onSellCar} carsForSale={p.carsList?.length ?? 0} gutter={G} />
  </View>;
}
