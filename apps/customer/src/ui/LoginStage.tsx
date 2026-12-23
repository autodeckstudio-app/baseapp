import { L } from "../lib/i18n";
import { LegalLinks } from "./LegalLinks";
import { useEffect, useState, type ReactNode } from "react";
import { Image, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { Logo, useExperienceTheme } from "@autodeck/ui/native";
import { AnimatedWordmark, LoginCar, LoginIntro, LoginLive } from "@autodeck/ui/web";
import { sceneImagery } from "../lib/imagery";
import { NavIcon } from "./NavIcon";
import { useReduceMotion } from "../lib/reduce-motion";
import { Ambient, Pane, T } from "./kit";

export const LOGIN_PERKS: { icon: "wash" | "pin" | "check"; text: string }[] = [
  { icon: "wash", text: "Book a wash in seconds" },
  { icon: "pin", text: "Track your car" },
  { icon: "check", text: "All bills and warranties" },
];
function PerkRotator() {
  const reduce = useReduceMotion(), { colors, name } = useExperienceTheme();
  const [i, setI] = useState(0);
  useEffect(() => { if (reduce) return; const t = setInterval(() => setI(n => (n + 1) % LOGIN_PERKS.length), 4000); return () => clearInterval(t); }, [reduce]);
  const perk = LOGIN_PERKS[i]!;
  return <View style={{ gap: 16 }}><View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}><View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: name === "light" ? "#E5ECF5" : "#2A3A50", alignItems: "center", justifyContent: "center" }}><NavIcon name={perk.icon} color={colors.textPrimary} size={23} cut={name === "light" ? "#E5ECF5" : "#2A3A50"} /></View><Text accessibilityLiveRegion="polite" style={{ flex: 1, color: colors.textPrimary, fontSize: 15, lineHeight: 21, fontWeight: "600" }}>{perk.text}</Text></View><View style={{ flexDirection: "row", gap: 8 }}>{LOGIN_PERKS.map((p,n) => <Pressable key={p.text} accessibilityRole="button" accessibilityLabel={`Show tip ${n+1} of ${LOGIN_PERKS.length}`} hitSlop={10} onPress={() => setI(n)} style={{ height: 5, width: n === i ? 28 : 8, borderRadius: 4, backgroundColor: n === i ? colors.textPrimary : colors.borderSubtle }} />)}</View></View>;
}
const LOGIN_CARDS: { title: string; line: string; image: number }[] = [
  { title: "Wash", line: "Gentle, careful", image: require("../../assets/imagery/login-cards/wash-and-care.jpg") },
  { title: "Detailing", line: "Deep clean and shine", image: require("../../assets/imagery/login-cards/detailing.jpg") },
  { title: "Ceramic coating", line: "Gloss that lasts", image: require("../../assets/imagery/login-cards/ceramic-coating.jpg") },
  { title: "Paint protection", line: "Film over the paint", image: require("../../assets/imagery/login-cards/paint-protection.jpg") },
];
// Service cards that slide in from the right on the web sign-in; a plain row people can swipe on.
function LoginCards() {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 20 }} style={{ marginHorizontal: -20 }}><View style={{ width: 8 }} />{LOGIN_CARDS.map((c, i) => <View key={c.title} style={{ width: 168, height: 232, borderRadius: 28, overflow: "hidden", backgroundColor: "#1D1B26" }}><Image source={c.image} resizeMode="cover" style={{ position: "absolute", width: "100%", height: "100%" }} /><View style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: "45%", backgroundColor: "rgba(10,10,14,0.55)" }} /><Text style={{ position: "absolute", top: 14, left: 16, color: "#FFFFFF", fontSize: 12, fontWeight: "700", letterSpacing: 1 }}>{`0${i + 1}`}</Text><View style={{ position: "absolute", left: 16, right: 12, bottom: 16, gap: 2 }}><Text style={{ color: "#FFFFFF", fontSize: 19, fontWeight: "700" }}>{c.title}</Text><Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 13 }}>{c.line}</Text></View></View>)}</ScrollView>;
}
export function LoginStage({ title, copy, error, action, children }: { title: string; copy?: string; error?: string | null; action?: ReactNode; children: ReactNode }) {
  const { height } = useWindowDimensions(), { name, colors } = useExperienceTheme();
  const compact = height < 700, web = Platform.OS === "web";
  const router = useRouter();
  if (web) {
    // Web: the silver live sign-in page. Help sits with the small links under the button; the car credit lives on the You tab.
    const helpLink = <Pressable accessibilityRole="link" accessibilityLabel="Help" hitSlop={12} onPress={() => router.push("/(tabs)/help" as never)} style={{ paddingVertical: 6 }}><Text style={{ color: "#3A3F47", fontSize: 14, fontWeight: "700" }}><L>Help</L></Text></Pressable>;
    return <LoginLive kicker="AutoDeck car care" line1="Drive away" line2="new" note="By continuing you agree to our terms and privacy policy." action={action}>{error ? <View accessibilityRole="alert" style={{ padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.danger, backgroundColor: "#FFFFFF" }}><T role="caption" tone="danger">{error}</T></View> : null}<View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", columnGap: 22 }}>{children}{helpLink}</View><LegalLinks onDark={false} credit={false} /></LoginLive>;
  }
  return <Ambient>{web ? <LoginIntro /> : null}<ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 20, paddingTop: web ? "calc(24px + env(safe-area-inset-top, 0px))" as never : 24, paddingBottom: web ? "calc(24px + env(safe-area-inset-bottom, 0px))" as never : 24 }}><View style={{ width: "100%", maxWidth: 440, gap: 24 }}>
    <View style={{ alignItems: "center", paddingVertical: 10 }}>{web ? <Pressable accessibilityRole="link" accessibilityLabel="Help" hitSlop={12} onPress={() => router.push("/(tabs)/help" as never)} style={{ position: "absolute", right: 0, top: 0, paddingVertical: 8 }}><Text style={{ color: colors.textSecondary, fontSize: 15, fontWeight: "600" }}><L>Help</L></Text></Pressable> : null}{web ? <AnimatedWordmark onDark={name !== "light"} height={compact ? 40 : 52} id="adcust" /> : <Logo onDark={name !== "light"} variant="stacked" height={compact ? 56 : 72} />}</View>
    {web ? <LoginCar /> : <View style={{ height: compact ? 120 : 180, borderRadius: 28, overflow: "hidden", backgroundColor: colors.surface }}><Image source={sceneImagery.login} resizeMode="cover" style={{ width: "100%", height: "100%" }} /></View>}
    {web ? <LoginCards /> : null}
    <Pane pad="inset"><View style={{ gap: 24 }}><T role="title" style={{ fontSize: 28, lineHeight: 34 }}>{title}</T>{copy ? <T tone="secondary">{copy}</T> : <PerkRotator />}<View style={{ gap: 12 }}>{children}</View>{error ? <View accessibilityRole="alert" style={{ padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.danger }}><T role="caption" tone="danger">{error}</T></View> : null}<T role="caption" tone="secondary">Google sign-in only. We never ask for a password.</T></View></Pane>
    <LegalLinks onDark={name !== "light"} />
  </View></ScrollView></Ambient>;
}
