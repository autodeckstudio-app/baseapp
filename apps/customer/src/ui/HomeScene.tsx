// Home, phase 1 design (Dec 2026): one big line about the car, the car itself,
// one black button, then care status, services, Club, the studio and extras.
// Every value comes from the screen's live reads; an empty source hides its section.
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
import { FloatingObject } from "./FloatingObject";
import { HomeRing } from "./HomeRing";
import { NavIcon, type NavIconName } from "./NavIcon";
import { formatPlate } from "./kit";
import { detailingImage, serviceImagery } from "../lib/imagery";
import logoDay from "../../assets/brand/wordmark-light.png";
import logoNight from "../../assets/brand/wordmark-dark.png";

const ORANGE = "#E5640F";
const LINK = "#C2560C";
const GREEN = "#2FA84F";
const web = Platform.OS === "web";
const display = { fontWeight: "800" as const, letterSpacing: -1 };
const grad = (css: string, fallback: string): ViewStyle => (web ? ({ backgroundImage: css } as ViewStyle) : { backgroundColor: fallback });

/** The five service homes in the approved order, each with its own photograph and big word. */
const RAIL: Array<{ key: string; label: string; word: string; cats: string[]; image: ImageSourcePropType }> = [
  { key: "washing", label: "Wash & care", word: "Wash", cats: ["washing"], image: serviceImagery.washing },
  { key: "paint", label: "Protection", word: "Protect", cats: ["ppf", "ceramic"], image: serviceImagery.ppf },
  { key: "detailing", label: "Detailing", word: "Detail", cats: ["coating"], image: detailingImage },
  { key: "garage", label: "Garage", word: "Garage", cats: ["garage", "inspection", "other"], image: serviceImagery.garage },
  { key: "modifications", label: "Modifications", word: "Modify", cats: ["modifications", "tinting"], image: serviceImagery.modifications },
];
void SERVICE_HOMES;

const rupeeValue = (s: string) => { const n = Number(s.replace(/[^0-9]/g, "")); return s.includes("\u20b9") && n > 0 ? n : null; };
/** The lowest real price in a home, or null. Quote-only services never set a "from" price. */
export function fromPrice(services: HomeViewProps["services"], cats: string[]): string | null {
  let best: { n: number; text: string } | null = null;
  for (const s of services) { if (!cats.includes(s.category)) continue; const n = rupeeValue(s.price); if (n !== null && (!best || n < best.n)) best = { n, text: s.price.replace(/^From /, "") }; }
  return best ? `from ${best.text}` : null;
}

/** Same side gutter as Screen, so rails can run edge to edge. */
function useGutter() { const { width } = useWindowDimensions(); return width < 360 ? layout.screenInsetCompact : layout.screenInset; }

function SectionHead({ title, link, onPress }: { title: string; link?: string; onPress?: () => void }) {
  const { colors } = useExperienceTheme();
  const G = useGutter();
  return <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: G }}>
    <Text accessibilityRole="header" style={{ ...display, fontSize: 24, color: colors.textPrimary }}>{title}</Text>
    {link && onPress ? <Pressable accessibilityRole="button" accessibilityLabel={link} onPress={onPress} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ fontSize: 14, fontWeight: "600", color: LINK }}>{link}</Text></Pressable> : null}
  </View>;
}

function CarHero({ p }: { p: HomeViewProps }) {
  const { colors } = useExperienceTheme();
  const i = Math.max(0, p.cars.findIndex((c) => c.id === (p.activeCarId ?? p.cars[0]?.id)));
  const car: HomeCar | undefined = p.cars[i];
  if (!car) {
    return <Pressable testID="home-add-car" accessibilityRole="button" accessibilityLabel="Add a car" onPress={p.onAddCar} style={{ height: 260, borderRadius: 30, overflow: "hidden", backgroundColor: "#1C1C1E", alignItems: "center", justifyContent: "center", gap: 10 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(255,255,255,.14)", alignItems: "center", justifyContent: "center" }}><NavIcon name="garage" cut="#1C1C1E" color="#FFFFFF" size={26} /></View>
      <Text style={{ ...display, fontSize: 26, color: "#FFFFFF" }}>Add your car</Text>
      <Text style={{ fontSize: 14, color: "rgba(255,255,255,.75)" }}>Book, track and keep its papers here</Text>
    </Pressable>;
  }
  const go = (n: number) => { const next = p.cars[(n + p.cars.length) % p.cars.length]; if (next && p.onSelectCar) p.onSelectCar(next.id); };
  return <View testID="home-car-hero" accessible={false} style={{ height: 380, borderRadius: 30, overflow: "hidden", backgroundColor: "#1C1C1E", ...(web ? ({ boxShadow: "0 24px 50px rgba(0,0,0,.16)" } as ViewStyle) : {}) }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${car.title}`} onPress={() => p.onCar(car)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      accessibilityActions={p.cars.length > 1 ? [{ name: "increment", label: "Next car" }, { name: "decrement", label: "Previous car" }] : undefined}
      onAccessibilityAction={(e) => go(i + (e.nativeEvent.actionName === "increment" ? 1 : -1))}>
      {car.hasPhoto ? <CarThumb car={car.vehicle as never} height={380} radius={0} /> : <CategoryCarImage category={car.category ?? null} height={380} captionTop={58} />}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, ...grad("linear-gradient(180deg, rgba(0,0,0,.25) 0%, rgba(0,0,0,0) 28%, rgba(0,0,0,0) 55%, rgba(0,0,0,.72) 100%)", "rgba(0,0,0,.25)") }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 24, alignItems: "center", gap: 4, paddingHorizontal: 16 }}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ ...display, fontSize: 30, color: "#FFFFFF" }}>{car.title}</Text>
        {car.sub ? <Text style={{ fontSize: 14, color: "rgba(255,255,255,.85)" }}>{car.sub}</Text> : null}
      </View>
    </Pressable>
    <View pointerEvents="box-none" style={{ position: "absolute", top: 16, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <View pointerEvents="none" style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: "rgba(255,255,255,.92)" }}><Text style={{ fontSize: 13, fontWeight: "600", letterSpacing: 1, color: "#111113" }}>{formatPlate(car.plate)}</Text></View>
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
  const card: ViewStyle = { backgroundColor: colors.surface, borderRadius: 24 };
  const muted = colors.textSecondary;
  const event = p.live && !p.live.idle ? p.live : null;
  const nudge = event ? null : pickIdleNudge({ reminder: p.reminders[0] ?? null, need: null, rebook: null, onReminder: p.onReminders });
  const action = event ? (event.kicker === "Needs your OK" ? "Review" : event.kicker === "Next visit" || event.kicker === "Payment due" ? "View" : "Track") : nudge?.cta ?? null;
  const actionPress = event?.onPress ?? nudge?.onPress ?? p.onBook;
  const book = p.book ?? null;
  const contacts: Array<{ key: string; label: string; icon: NavIconName; onPress: () => void }> = [...(p.quick ?? []), ...(p.social ?? []).map((s) => ({ key: s.key, label: s.icon === "channel" ? "Channel" : s.title, icon: s.icon, onPress: s.onPress }))];
  const ringColor = (t: string) => (t === "good" ? GREEN : t === "accent" ? ORANGE : colors.borderSubtle);

  return <View testID="home-scene" style={{ gap: 32, marginHorizontal: -G }}>
    {/* Top bar: account, wordmark, notifications. */}
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: G }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Your account" onPress={p.onAvatar} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", ...(web ? ({ boxShadow: "0 1px 3px rgba(0,0,0,.08)" } as ViewStyle) : {}) }}>
        <Text style={{ fontSize: 16, fontWeight: "600", color: colors.textPrimary }}>{p.initial}</Text>
      </Pressable>
      <Image testID="app-bar-wordmark" accessibilityLabel="AutoDeck" source={light ? logoDay : logoNight} resizeMode="contain" style={{ width: 120, height: 18 }} />
      <Pressable accessibilityRole="button" accessibilityLabel={p.unread > 0 ? `Notifications, ${p.unread} unread` : "Notifications"} onPress={p.onBell} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", ...(web ? ({ boxShadow: "0 1px 3px rgba(0,0,0,.08)" } as ViewStyle) : {}) }}>
        <FloatingObject name="bell" size={20} />
        {p.unread > 0 ? <View style={{ position: "absolute", top: 10, right: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: ORANGE, borderWidth: 2, borderColor: colors.surface }} /> : null}
      </Pressable>
    </View>

    {/* Greeting and the one line that matters. */}
    <View style={{ alignItems: "center", gap: 8, paddingHorizontal: 28 }}>
      <Text testID="home-greeting" style={{ fontSize: 15, color: muted, textAlign: "center" }}>{p.greeting}</Text>
      <Text accessibilityRole="header" style={{ ...display, fontSize: 32, lineHeight: 35, textAlign: "center", color: colors.textPrimary }}>{p.headline ?? p.greeting}</Text>
    </View>

    {p.stories ? <View style={{ paddingHorizontal: G }}>{p.stories}</View> : null}

    {/* The car, then one action. */}
    <View style={{ gap: 16, paddingHorizontal: G }}>
      {event || nudge ? <Pressable testID="home-state-dock" accessibilityRole="button" accessibilityLabel={action ?? "Open"} onPress={actionPress} style={{ ...card, padding: 16, flexDirection: "row", alignItems: "center", gap: 14 }}>
        {event && p.progress !== null ? <HomeRing value={p.progress / 100} color={ORANGE} track={colors.borderSubtle} size={44} stroke={5} ink={colors.textPrimary} muted={colors.textTertiary} /> : <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: event ? ORANGE : colors.danger }} />}
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontSize: 12, letterSpacing: 1.2, textTransform: "uppercase", color: muted }}>{event?.kicker ?? nudge?.kicker}</Text>
          <Text style={{ fontSize: 16, fontWeight: "600", color: colors.textPrimary }}>{event?.title ?? nudge?.title}</Text>
          {event?.detail || nudge?.detail ? <Text style={{ fontSize: 13, color: muted }}>{event?.detail ?? nudge?.detail}</Text> : null}
          {event?.ready ? <Text style={{ fontSize: 13, color: muted }}>Ready by {event.ready}</Text> : null}
        </View>
        <Text style={{ fontSize: 14, fontWeight: "600", color: LINK }}>{action}</Text>
      </Pressable> : null}
      <CarHero p={p} />
      {book && p.cars.length > 0 ? <Pressable testID="home-book" accessibilityRole="button" accessibilityLabel={book.label} onPress={book.onPress} style={({ pressed }) => ({ minHeight: 56, borderRadius: 28, backgroundColor: "#111113", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
        <Text style={{ color: "#FFFFFF", fontSize: 17, fontWeight: "600" }}>{book.label}</Text>
      </Pressable> : null}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 6 }}>
        {p.studio.openText ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.studio.open === false ? colors.danger : GREEN }} /><Text numberOfLines={1} style={{ fontSize: 14, color: colors.textSecondary }}>Studio: {p.studio.openText.replace(/^Open now, /, "open ")}</Text></View> : <View />}
        <Pressable accessibilityRole="button" accessibilityLabel="All services" onPress={p.onAllServices} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ fontSize: 14, fontWeight: "600", color: LINK }}>All services</Text></Pressable>
      </View>
    </View>

    {p.banner ? <View style={{ paddingHorizontal: G, gap: 12 }}>{p.banner}</View> : null}

    {/* Care status: three rings from the car's own records. */}
    {p.care?.length && p.cars.length ? <View testID="home-care" style={{ gap: 14 }}>
      <SectionHead title="Care status" link="Details" onPress={p.onReminders} />
      <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: G }}>
        {p.care.map((c) => <View key={c.key} accessible accessibilityLabel={`${c.label}: ${c.detail}`} style={{ ...card, flex: 1, minWidth: 0, paddingVertical: 16, paddingHorizontal: 6, alignItems: "center", gap: 8 }}>
          <HomeRing value={c.value} color={ringColor(c.tone)} track={light ? "#F1F1F4" : colors.borderSubtle} shield={c.key === "protection" && c.value === null} ink={colors.textPrimary} muted={colors.textTertiary} />
          <Text style={{ fontSize: 15, fontWeight: "600", color: colors.textPrimary }}>{c.label}</Text>
          <Text style={{ fontSize: 12, lineHeight: 16, color: muted, textAlign: "center" }}>{c.detail}</Text>
        </View>)}
      </View>
    </View> : null}

    {/* Services: five big photographs. */}
    <View style={{ gap: 14 }}>
      <SectionHead title="Services" link="See all" onPress={p.onAllServices} />
      <ScrollView testID="home-service-shortcuts" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: G, paddingBottom: 4 }}>
        {RAIL.map((h) => { const from = fromPrice(p.services, h.cats); return <Pressable key={h.key} accessibilityRole="button" accessibilityLabel={h.label} onPress={() => p.onCategory(h.key)} style={{ width: 200, height: 270, borderRadius: 28, overflow: "hidden", backgroundColor: "#1C1C1E" }}>
          <Image source={h.image} resizeMode="cover" style={{ position: "absolute", width: "100%", height: "100%" }} />
          <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, ...grad("linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,.72) 100%)", "rgba(0,0,0,.3)") }} />
          <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 22, alignItems: "center", gap: 4 }}>
            <Text style={{ ...display, fontSize: 30, color: "#FFFFFF" }}>{h.word}</Text>
            <Text style={{ fontSize: 13, color: "rgba(255,255,255,.88)" }}>{from ?? h.label}</Text>
          </View>
        </Pressable>; })}
      </ScrollView>
    </View>

    {/* Club. */}
    <View style={{ paddingHorizontal: G }}>
      <View testID="home-club" style={{ borderRadius: 30, padding: 22, gap: 18, borderWidth: 1, borderColor: light ? "#F6DCC8" : colors.borderSubtle, ...(light ? grad("linear-gradient(135deg, #FFF1E6 0%, #FFFFFF 60%)", "#FFF6EE") : { backgroundColor: colors.surface }) }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Image source={light ? logoDay : logoNight} resizeMode="contain" style={{ width: 84, height: 13 }} /><Text style={{ fontSize: 12, fontWeight: "600", letterSpacing: 3, color: colors.textPrimary }}>CLUB</Text></View>
          {p.club?.tier ? <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: "#111113" }}><Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "600" }}>{p.club.tier}</Text></View> : null}
        </View>
        {p.club ? <View style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
          <HomeRing value={p.club.total > 0 ? p.club.left / p.club.total : 0} color={ORANGE} track={light ? "#F6DCC8" : colors.borderSubtle} size={88} stroke={9} label={`${p.club.left}/${p.club.total}`} ink={colors.textPrimary} muted={colors.textTertiary} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ ...display, fontSize: 22, color: colors.textPrimary }}>{p.club.left} wash{p.club.left === 1 ? "" : "es"} left</Text>
            {p.club.detail ? <Text style={{ fontSize: 14, color: muted }}>{p.club.detail}</Text> : null}
          </View>
        </View> : <View style={{ gap: 6 }}>
          <Text style={{ ...display, fontSize: 22, color: colors.textPrimary }}>Washes on a plan</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: muted }}>Regular washes for one car, booked in a tap.</Text>
        </View>}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          {p.club && p.onUseWash ? <Pressable accessibilityRole="button" accessibilityLabel="Use a wash" onPress={p.onUseWash} style={{ minHeight: 48, paddingHorizontal: 24, borderRadius: 24, backgroundColor: "#111113", justifyContent: "center" }}><Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "600" }}>Use a wash</Text></Pressable> : <View />}
          <Pressable accessibilityRole="button" accessibilityLabel={p.club ? "View plan" : "Explore the Club"} onPress={p.onMembership} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ fontSize: 15, fontWeight: "600", color: LINK }}>{p.club ? "View plan" : "Explore the Club"}</Text></Pressable>
        </View>
      </View>
    </View>

    <CampaignSlot campaign={p.campaign} />

    {/* This week at the studio: the newest story. */}
    {p.week ? <View style={{ gap: 14 }}>
      <SectionHead title="This week at the studio" />
      <View style={{ paddingHorizontal: G }}>
        <Pressable testID="home-week" accessibilityRole="button" accessibilityLabel={`Play ${p.week.title}`} onPress={p.week.onPress} style={{ height: 220, borderRadius: 28, overflow: "hidden", backgroundColor: "#1C1C1E" }}>
          {p.week.image ? <Image source={{ uri: p.week.image }} resizeMode="cover" style={{ position: "absolute", width: "100%", height: "100%" }} /> : null}
          <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, ...grad("linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,.75) 100%)", "rgba(0,0,0,.35)") }} />
          <View pointerEvents="none" style={{ position: "absolute", top: "38%", alignSelf: "center", width: 60, height: 60, borderRadius: 30, backgroundColor: "rgba(255,255,255,.25)", alignItems: "center", justifyContent: "center" }}><View style={{ marginLeft: 4, width: 0, height: 0, borderTopWidth: 10, borderBottomWidth: 10, borderLeftWidth: 16, borderTopColor: "transparent", borderBottomColor: "transparent", borderLeftColor: "#FFFFFF" }} /></View>
          <View pointerEvents="none" style={{ position: "absolute", left: 18, right: 18, bottom: 18 }}><Text style={{ color: "#FFFFFF", fontSize: 17, fontWeight: "600" }}>{p.week.title}</Text><Text style={{ color: "rgba(255,255,255,.8)", fontSize: 13 }}>{p.week.sub}</Text></View>
        </Pressable>
      </View>
    </View> : null}

    {/* What owners say: real reviews only. */}
    {p.reviews && p.reviews.recent.length ? <View testID="home-reviews" style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: G }}>
        <Text accessibilityRole="header" style={{ ...display, fontSize: 24, color: colors.textPrimary }}>What owners say</Text>
        {p.reviews.average !== null ? <Text style={{ fontSize: 14, color: muted }}>{`${p.reviews.average.toFixed(1)} of 5 \u00b7 ${p.reviews.count} review${p.reviews.count === 1 ? "" : "s"}`}</Text> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: G }}>
        {p.reviews.recent.slice(0, 6).map((r, n) => <View key={n} style={{ ...card, width: 280, padding: 18, gap: 12 }}>
          <View accessible accessibilityLabel={`${r.rating} of 5`} style={{ flexDirection: "row", gap: 4 }}>{[0, 1, 2, 3, 4].map((s) => <View key={s} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: s < r.rating ? ORANGE : colors.borderSubtle }} />)}</View>
          <Text numberOfLines={4} style={{ fontSize: 15, lineHeight: 22, color: colors.textPrimary }}>{r.comment}</Text>
        </View>)}
      </ScrollView>
    </View> : null}

    {/* The studio. */}
    <View style={{ paddingHorizontal: G }}>
      <View style={{ ...card, borderRadius: 30, overflow: "hidden" }}>
        <StudioFooterMockup />
        <View style={{ padding: 18, gap: 14 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`The studio, ${p.studio.hours}${p.studio.openText ? ", " + p.studio.openText : ""}. Open the studio page`} onPress={p.onStudio} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10, minHeight: 44 }}>
            <View style={{ flex: 1, gap: 2 }}><Text style={{ ...display, fontSize: 22, color: colors.textPrimary }}>AutoDeck Studio</Text><Text style={{ fontSize: 14, color: muted }}>{p.studio.hours}</Text></View>
            {p.studio.openText ? <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: p.studio.open === false ? "#FDECEC" : "#E8F6EC" }}><Text style={{ fontSize: 12, fontWeight: "600", color: p.studio.open === false ? "#B42318" : "#1E7A3A" }}>{p.studio.openText}</Text></View> : null}
          </Pressable>
          {contacts.length ? <View testID="home-studio-contacts" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {contacts.map((b) => <Pressable key={b.key} accessibilityRole="button" accessibilityLabel={b.label} onPress={b.onPress} style={{ flexGrow: 1, flexBasis: "30%", minHeight: 64, borderRadius: 18, backgroundColor: light ? "#F5F5F7" : colors.canvas, alignItems: "center", justifyContent: "center", gap: 6 }}>
              <NavIcon cut={light ? "#F5F5F7" : colors.canvas} name={b.icon} size={20} color={colors.textPrimary} />
              <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: colors.textPrimary }}>{b.label}</Text>
            </Pressable>)}
          </View> : null}
        </View>
      </View>
    </View>

    {/* Extras. */}
    <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: G }}>
      {p.onGift ? <Pressable accessibilityRole="button" accessibilityLabel="Gift a wash" onPress={p.onGift} style={{ ...card, flex: 1, minHeight: 84, borderRadius: 22, padding: 16, justifyContent: "center", gap: 4 }}><Text style={{ fontSize: 15, fontWeight: "600", color: colors.textPrimary }}>Gift a wash</Text><Text style={{ fontSize: 13, color: muted }}>Send on WhatsApp</Text></Pressable> : null}
      {p.onBuyCar ? <Pressable accessibilityRole="button" accessibilityLabel="Buy or sell a car" onPress={p.onBuyCar} style={{ ...card, flex: 1, minHeight: 84, borderRadius: 22, padding: 16, justifyContent: "center", gap: 4 }}><Text style={{ fontSize: 15, fontWeight: "600", color: colors.textPrimary }}>Buy or sell a car</Text><Text style={{ fontSize: 13, color: muted }}>Through the studio</Text></Pressable> : null}
    </View>
  </View>;
}
