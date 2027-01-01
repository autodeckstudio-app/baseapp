import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { metrics, cardBox } from "../lib/metrics";
import { NavIcon, type NavIconName } from "./NavIcon";
import { FreshPage, Ring, mark, mv } from "./touches";
import { useReduceMotion } from "../lib/reduce-motion";
// Customer app building blocks on the AutoDeck experience theme: the dark
// studio ground, one warm amber light, glass panes for the raised layer.
// Screens compose these instead of styling raw views.
import { backFallback } from "../lib/back-nav";
import { AppBar } from "./AppBar";
import { createContext, isValidElement, useContext, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useRouter, useSegments, useFocusEffect } from "expo-router";
// Compact, labelled glass actions. Primary intent keeps a warm rim, never a large orange fill.
import { useReduceTransparency, type GlassProps, useExperienceTheme, ExperienceThemeProvider, onTabPressed, glassPane } from "@autodeck/ui/native";
import { stage } from "@autodeck/ui/tokens";
import { Floor, SectionName, panelBox } from "./floor";
import { Ghost, HeadRow, StageHead } from "./stage";
import { useWorld } from "./use-world";
import type { Scene as WorldScene } from "../lib/world";
import { pageScrolled } from "../lib/world-state";
import { isSheet, pageArrives, pageLeaves } from "../lib/page-move";
import { material, fontFamily, layout, radius, space, type as typeScale, type TypeRole } from "@autodeck/ui/theme";

const FALLBACK: Record<TypeRole["family"], string> = {
  display: Platform.select({ web: "Montserrat, Inter, 'Noto Sans Gujarati', 'Noto Sans Devanagari', system-ui, sans-serif", default: "System" }) ?? "System",
  body: Platform.select({ web: "Inter, 'Noto Sans Gujarati', 'Noto Sans Devanagari', system-ui, sans-serif", default: "System" }) ?? "System",
  data: Platform.select({ web: "Inter, 'Noto Sans Gujarati', 'Noto Sans Devanagari', system-ui, sans-serif", default: "Menlo" }) ?? "Menlo",
};

export function textStyle(role: keyof typeof typeScale): TextStyle {
  const r: TypeRole = typeScale[role];
  return {
    fontFamily: Platform.OS === "web" ? FALLBACK[r.family] : fontFamily[r.family],
    fontSize: r.size,
    lineHeight: r.lineHeight,
    fontWeight: r.weight,
    letterSpacing: r.letterSpacing,
    ...(r.uppercase ? { textTransform: "uppercase" as const } : {}),
    ...(r.tabular ? { fontVariant: ["tabular-nums" as const] } : {}),
  };
}

import { ACCENT_TEXT_ROLES } from "../lib/accent";
import { useLang } from "../lib/i18n";
export function T({
  role = "body",
  tone = "primary",
  style,
  children,
  numberOfLines,
  asWritten,
}: {
  /** Words a person typed: never swapped for the app language. */
  asWritten?: boolean;
  role?: keyof typeof typeScale;
  tone?: "primary" | "secondary" | "tertiary" | "accent" | "premium" | "danger" | "onAccent";
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
}) {
  const { name, colors } = useExperienceTheme();
  const { t } = useLang();
  // Accent text is for small highlights only. Large roles (prices, titles, data) stay neutral. See lib/accent.ts.
  if (tone === "accent" && !ACCENT_TEXT_ROLES.includes(role as string)) tone = "primary";
  const color = {
    primary: colors.textPrimary,
    secondary: colors.textSecondary,
    tertiary: colors.textTertiary,
    accent: name === "night" ? "#F5A25A" : colors.accentStrong,
    premium: colors.premium,
    danger: colors.danger,
    onAccent: colors.textOnAccent,
  }[tone];
  return (
    <Text numberOfLines={numberOfLines} style={[textStyle(role), { color }, style]}>
      {typeof children === "string" && !asWritten ? t(children) : children}
    </Text>
  );
}

/** Full screen: ambient ground, scrolling column capped at reading width. */
// One header on every screen: avatar (or Back on a drill-down), screen name, bell. Same height everywhere.
// Tab roots (index, bookings, catalogue = Services, garage, profile) never show Back: the nav is their way around.
const BAR_TITLES: Record<string, string> = { bookings: "Bookings", catalogue: "Services", garage: "Garage", profile: "You", membership: "Club", notifications: "Notifications", studio: "The studio", help: "Help", cars: "Cars", book: "Book", approvals: "Approval", invoice: "Bill", gifts: "Gifts and offers", "quote-request": "Request a quote", quotes: "Your quotes", repairs: "Garage", checkup: "Check-up", settings: "Settings", store: "Store", offers: "Gifts and offers", search: "Search", messages: "Messages" };
function useBar(appBar?: string, onBackOverride?: () => void) {
  const router = useRouter();
  const segs = useSegments() as string[];
  const root = segs[1] ?? "";
  const fallback = backFallback(segs);
  const goBack = fallback ? () => (router.canGoBack() ? router.back() : router.replace(fallback as never)) : undefined;
  if (segs[0] !== "(tabs)") return appBar ? { title: appBar, back: onBackOverride ?? goBack } : null;
  // A page that is not a tab always shows Back, even when nobody gave it a name here.
  const title = appBar ?? BAR_TITLES[root] ?? (fallback ? "AutoDeck" : undefined);
  if (!title) return null;
  return { title, back: onBackOverride ?? goBack };
}

export function Ambient({ children }: { children?: ReactNode }) {
  return <View style={{ flex: 1, ...(Platform.OS === "web" ? {} : { backgroundColor: stage.night }) }}>{children}</View>;
}

/** Every quiet page opens the same way: its name and one line of real detail. */
export function PageHeader({ title, sub }: { title: string; sub?: string | null }) {
  return <HeadRow title={title} sub={sub} />;
}

/** One section heading size for every list on every page. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return typeof children === "string" ? <SectionName>{children}</SectionName> : <T role="heading">{children}</T>;
}

/** Where in the hall a page of words stands. */
function quietScene(segs: string[], sheet: boolean): Partial<WorldScene> {
  const root = segs[0] === "(tabs)" ? segs[1] ?? "" : segs[0] ?? "", dim = sheet ? 0.12 : 0.62;
  const spot: WorldScene["spot"] = root === "membership" || root === "gifts" || root === "offers" ? "club" : root === "store" || root === "shop" ? "store" : root === "book" ? "book" : root === "garage" ? "cars" : root === "catalogue" || root === "services" ? "service" : "quiet";
  return { spot: sheet ? "book" : spot, dim };
}

const ScreenScrollContext=createContext<()=>void>(()=>{});
const ScreenScrollCheckpointContext=createContext<()=>void>(()=>{});
export function Screen({
  children,
  scroll = true,
  header,
  scene,
  top,
  appBar,
  onBack,
  scrollIdentity = "screen",
  scrollCheckpointRef,
  bottomClearance = 96,
  tab = false,
  viewportBottomInset = 0,
  barTrailing,
  dock,
}: {
  /** One more icon in the bar, before the bell. */
  barTrailing?: ReactNode;
  /** Stays at the bottom while the page scrolls. */
  dock?: ReactNode;
  /** Shared tab header: avatar, screen name, bell. Pass the screen name. */
  appBar?: string;
  /** A level inside one screen (Services category) steps back here instead of using a second back link. */
  onBack?: (() => void) | undefined;
  /** In-screen route identity, e.g. a catalogue category, each retains its own offset. */
  scrollIdentity?: string;
  scrollCheckpointRef?:{current:(()=>void)|null};
  /** Clearance above the floating navigation, including its raised Home button. */
  bottomClearance?: number;
  /** One of the five main tabs: the wider section gap Home and Services use. */
  tab?: boolean;
  viewportBottomInset?: number;
  children: ReactNode;
  scroll?: boolean;
  /** The page's name on the dark band. */
  header?: ReactNode;
  /** A picture scene instead of the plain band. It places the bar over its picture. */
  scene?: ((frame: { bar: ReactNode; gutter: number }) => ReactNode) | undefined;
  /** Pinned above the scroll area (sticky chips, search). */
  top?: ReactNode;
}) {
  // Expo Router supplies native insets. Web must use the viewport CSS inset,
  // not add the provider inset again. Keep it outside both header/scroll paths.
  const safeInsets = useContext(SafeAreaInsetsContext);
  const safeTop = (Platform.OS === "web" ? "env(safe-area-inset-top, 0px)" : safeInsets?.top ?? 0) as unknown as number;
  const scrollRef = useRef<ScrollView>(null);
  const bar = useBar(appBar, onBack);
  // Screen deliberately removes unfocused content. Keep offsets outside that ScrollView lifecycle.
  const offsets=useRef(new Map<string,number>()), restorePending=useRef(false),scrollActive=useRef(true);
  const activeScrollIdentity=useRef(scrollIdentity);activeScrollIdentity.current=scrollIdentity;
  const restoreOffset=useCallback(()=>{if(restorePending.current)scrollRef.current?.scrollTo({y:offsets.current.get(scrollIdentity)??0,animated:false})},[scrollIdentity]);
  const cancelRestore=()=>{restorePending.current=false};
  const checkpoint=()=>{const node=scrollRef.current?.getScrollableNode?.() as {scrollTop?:number}|undefined;if(Platform.OS==='web'&&typeof node?.scrollTop==='number')offsets.current.set(scrollIdentity,node.scrollTop);scrollActive.current=false;restorePending.current=true};
  if(scrollCheckpointRef)scrollCheckpointRef.current=checkpoint;
  const {width}=useWindowDimensions();
  const gutter=layout.screenInset;
  const [focused, setFocused] = useState(true), [fresh, setFresh] = useState(true), open = useRef(false);
  useFocusEffect(useCallback(() => {
    open.current=true;scrollActive.current=true;setFocused(true);
    restorePending.current=true;
    return () => {
      // A browser focus/click may scroll just before blur, ahead of throttled onScroll.
      // Sample its actual node before teardown so the last visible origin wins.
      if(Platform.OS==='web'&&!restorePending.current){const node=scrollRef.current?.getScrollableNode?.() as {scrollTop?:number}|undefined;if(typeof node?.scrollTop==='number')offsets.current.set(scrollIdentity,node.scrollTop);}
      if(Platform.OS==='web')pageLeaves(dom());
      open.current=false;scrollActive.current=false;restorePending.current=false;setFocused(false);setFresh(false)
    };
  }, [scrollIdentity]));
  // After Back the router can build the page that was left once more, behind this one. It was never opened, so it shows nothing.
  const page = useRef<View>(null);
  const dom = () => page.current as unknown as HTMLElement | null;
  const behind = () => Platform.OS === "web" && !open.current && !!dom()?.closest?.("[aria-hidden=true]");
  // Back takes the page away at once, so its picture is made while it is still there.
  useLayoutEffect(()=>()=>{if(Platform.OS==="web"&&open.current)pageLeaves(dom())},[]);
  useEffect(()=>{if(behind())setFocused(false)},[]);
  useEffect(()=>{if(focused)restoreOffset()},[focused,restoreOffset]);
  useEffect(() => { if (Platform.OS !== "web" || !focused || behind()) return; const el = dom(); if (el) pageArrives(el); pageScrolled(offsets.current.get(activeScrollIdentity.current) ?? 0); }, [focused]);
  const segs = useSegments() as string[];
  const sheet = Platform.OS === "web" && !tab && isSheet(segs.join("/"));
  useWorld(focused ? quietScene(segs, sheet) : null, 0);
  const myTab = segs[0] === "(tabs)" ? (segs[1] ?? "index") : "";
  useEffect(() => onTabPressed((t) => { if (t === myTab) {restorePending.current=false;offsets.current.set(activeScrollIdentity.current,0);scrollRef.current?.scrollTo({ y: 0, animated: true });} }), [myTab]);
  const appBarRow = bar ? <AppBar onBack={bar.back} trailing={barTrailing} /> : null;
  const floor = <Floor gutter={gutter} bottom={bottomClearance} gap={tab ? metrics.tabGap : metrics.sectionGap}>{children}</Floor>;
  // The open part scrolls away with the page; the hall behind it dims and lifts (lib/world-state.ts).
  const content = <>{top ? null : scene ? scene({ bar: appBarRow, gutter }) : <NightBand><StageHead gutter={gutter} bar={appBarRow}>{header}</StageHead></NightBand>}{floor}</>;
  if (!focused) return null;
  return (
    <FreshPage.Provider value={fresh}><Ambient>
      <View ref={page} testID="screen-safe-area" {...mark("page")} style={{flex:1,paddingTop:safeTop}}>
      {sheet ? <Pressable accessible={false} tabIndex={-1} aria-hidden onPress={bar?.back} {...mv("peek")} /> : null}
      <View testID={sheet ? "glass-sheet" : undefined} style={sheet ? { flex: 1, width: "100%", maxWidth: 632, alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden", ...glassPane(true), borderBottomWidth: 0 } : { flex: 1 }}>
      {top ? <NightBand><StageHead gutter={gutter} bar={appBarRow} pinned><View style={{ gap: space.gap }}>{header}{top}</View></StageHead></NightBand> : null}
      {scroll ? <ScrollView {...(tab ? mark("pull") : {})} style={viewportBottomInset?{marginBottom:viewportBottomInset}:undefined} showsVerticalScrollIndicator={false} testID="screen-scroll" ref={scrollRef} scrollEventThrottle={16} onLayout={restoreOffset} onContentSizeChange={restoreOffset} onScrollBeginDrag={cancelRestore} onTouchStart={cancelRestore} {...(Platform.OS==='web'?{onWheel:cancelRestore}:{})} onScroll={(e) => {if(!scrollActive.current)return;const y=e.nativeEvent.contentOffset.y;const target=offsets.current.get(scrollIdentity)??0;if(restorePending.current){if(Math.abs(y-target)>1)return;restorePending.current=false;}offsets.current.set(scrollIdentity,y);pageScrolled(y)}} contentContainerStyle={{ flexGrow: 1 }}><ScreenScrollCheckpointContext.Provider value={checkpoint}><ScreenScrollContext.Provider value={()=>{restorePending.current=false;offsets.current.set(scrollIdentity,0);scrollRef.current?.scrollTo({y:0,animated:true})}}>{content}</ScreenScrollContext.Provider></ScreenScrollCheckpointContext.Provider></ScrollView> : content}
      {focused ? dock : null}
      </View></View>
    </Ambient></FreshPage.Provider>
  );
}

/** Anything placed on the dark studio takes the light-on-dark colours by itself. */
export function NightBand({ children }: { children: ReactNode }) {
  return <ExperienceThemeProvider name="night">{children}</ExperienceThemeProvider>;
}

/** A list or a few lines sit straight on the page: rows and hairlines, no box (owner, 23 Dec 2026).
 *  `inset` is the one light card, for a form or something that needs setting apart. */
export function Pane({ children, pad = "gap", tone, fill, style, testID }: GlassProps) {
  const { colors } = useExperienceTheme();
  const id = testID ? { testID } : {};
  const wash = fill === "warm" ? colors.accentHaze : fill === "cool" ? colors.premiumHaze : colors.surface;
  return <View {...id} style={[{ ...panelBox, ...(tone ? { borderWidth: 1, borderColor: colors[tone] } : {}), ...(fill ? { backgroundColor: wash } : {}), paddingHorizontal: pad === "none" ? 0 : metrics.cardPad, paddingVertical: pad === "none" ? 0 : pad === "gap" ? 8 : metrics.cardPad, overflow: "hidden" }, style]}>{children}</View>;
}

export function Kicker({ children, tone = "tertiary" }: { children: ReactNode; tone?: "tertiary" | "accent" | "premium" }) {
  return (
    <T role="bodyStrong" tone={tone === "tertiary" ? "primary" : tone} style={{ fontSize: 14, lineHeight: 20 }}>
      {children}
    </T>
  );
}

/** Registration plate in the data face, normalized: GJ 01 AB 1234. */
export function formatPlate(reg: string): string {
  const s = reg.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/.exec(s);
  return m ? [m[1], m[2], m[3], m[4]].filter(Boolean).join(" ") : s;
}

export function Plate({ value }: { value: string }) {
  return (
    <View style={{ alignSelf: "flex-start", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#D1D3D8", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
      <T role="data" style={{ color: "#16181C", fontWeight: "700", letterSpacing: 1.2 }}>
        {formatPlate(value)}
      </T>
    </View>
  );
}

const ButtonRowContext = createContext(false);

/** Intrinsic slim actions share a line when they fit, otherwise wrap in order. */
export function ButtonRow({ children }: { children: ReactNode }) {
  return <ButtonRowContext.Provider value={true}><View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>{children}</View></ButtonRowContext.Provider>;
}

const HOLD_MS = 1200;

/** Red outline button that fills while it is held. A keyboard or screen reader press, which cannot be held, confirms at once. */
function HoldToConfirm({ label, busy, disabled, onConfirm, style, testID }: { label: string; busy?: boolean | undefined; disabled?: boolean | undefined; onConfirm?: (() => void) | undefined; style?: StyleProp<ViewStyle>; testID?: string | undefined }) {
  const { colors } = useExperienceTheme();
  const reduceMotion = useReduceMotion();
  const fill = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touched = useRef(false);
  const [holding, setHolding] = useState(false);
  const off = !!disabled || !!busy;
  const release = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    fill.stopAnimation();
    fill.setValue(0);
    setHolding(false);
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return (
    <View style={[{ gap: 8, alignSelf: "stretch" }, style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: off, busy: !!busy }}
        disabled={off}
        onPressIn={() => {
          touched.current = true;
          setHolding(true);
          if (!reduceMotion) Animated.timing(fill, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false }).start();
          timer.current = setTimeout(() => { release(); onConfirm?.(); }, HOLD_MS);
        }}
        onPressOut={release}
        onPress={() => { if (touched.current) { touched.current = false; return; } onConfirm?.(); }}
        style={{ minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.danger, overflow: "hidden", alignItems: "center", justifyContent: "center", paddingHorizontal: 16, flexDirection: "row", gap: space.breath, opacity: off ? 0.64 : 1, ...(Platform.OS === "web" ? ({ userSelect: "none", WebkitTouchCallout: "none", cursor: "pointer" } as object) : {}) }}
      >
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: colors.danger, opacity: 0.18, width: fill.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }} />
        {busy ? <ActivityIndicator color={colors.danger} /> : null}
        <T numberOfLines={1} role="bodyStrong" tone="danger" style={{ fontWeight: "600", fontSize: 14, textAlign: "center", flexShrink: 1 }}>{label}</T>
      </Pressable>
      <T role="caption" tone="tertiary" style={{ textAlign: "center" }}>{holding ? "Keep holding" : "Press and hold to confirm"}</T>
    </View>
  );
}

export function Button({
  label,
  icon,
  onPress,
  kind = "primary",
  disabled,
  busy,
  hold,
  style,
  testID,
}: {
  label: string;
  /** Undoable work: the button must be held for a moment, so a stray tap never does it. */
  hold?: boolean;
  /** Explicitly opt in only when a familiar icon is clear in its local context. */
  icon?: NavIconName;
  onPress?: () => void;
  kind?: "primary" | "quiet" | "danger";
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors, name } = useExperienceTheme();
  const reduce=useReduceTransparency();
  const inButtonRow = useContext(ButtonRowContext);
  const primary = kind === "primary";
  const off = disabled || busy;
  // Retry is not obvious from an icon alone: refresh buttons keep their words beside the icon.
  const iconOnly = !!icon && icon !== "refresh";
  if (hold) return <HoldToConfirm label={label} busy={busy} disabled={disabled} onConfirm={onPress} style={style} testID={testID} />;
  return (
    <Pressable
      testID={testID}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: 44,
          alignSelf: "flex-start",
          // The space around a button comes from the page or card it sits in, so gaps stay equal.
          marginTop: 0,
          marginBottom: 0,
          borderRadius: 22,
          paddingHorizontal: 16,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: space.breath,
          // Compact hairline controls (19 Nov user pick of concept A): small ink primary, hairline outline quiet, no heavy shadows.
          ...(primary?{backgroundColor:name==="light"?"#16181C":"#ecf1f7",borderWidth:1,borderColor:"transparent"}:{backgroundColor:"transparent",borderWidth:1,borderColor:colors.borderSubtle}),
          ...(kind === "danger" ? { backgroundColor:"transparent", borderWidth:1, borderColor: colors.danger } : null),
          opacity: off ? 0.64 : 1,
          transform: pressed && !off ? [{ scale: 0.97 }] : [],
          ...(Platform.OS === "web" ? ({ transition: "transform 150ms ease, box-shadow 150ms ease, opacity 150ms ease", cursor: "pointer" } as object) : {}),
        },
        ...(iconOnly ? [{ minWidth:48, width:48, paddingHorizontal:0, marginTop:0, borderWidth:0, backgroundColor:"transparent", borderRadius:0, ...(Platform.OS==="web"?{backgroundImage:"none",boxShadow:"none",backdropFilter:"none"}: {}) } as ViewStyle] : []),
        style,
      ]}
    >
      {busy ? <Ring color={primary?(name==="light"?"#ffffff":"#202831"):colors.textPrimary} /> : null}
      {icon && !iconOnly && !busy ? <NavIcon name={icon} size={16} color={kind === "danger" ? colors.danger : primary ? (name==="light"?"#ffffff":"#202831") : colors.textPrimary} cut={name === "light" ? "#FFFFFF" : "#252C35"}/> : null}
      {iconOnly ? (!busy ? <NavIcon name={icon} size={24} color={kind === "danger" ? colors.danger : colors.textPrimary} cut={name === "light" ? "#FFFFFF" : "#252C35"}/> : null) : <T numberOfLines={1} role="bodyStrong" tone={kind === "danger" ? "danger" : "primary"} style={[{textAlign:"center",flexShrink:1},{fontWeight:"600",fontSize:14,color:kind === "danger" ? undefined : primary ? (name==="light"?"#ffffff":"#202831") : colors.textPrimary}]}>
        {label}
      </T>}
    </Pressable>
  );
}

export function Row({
  title,
  detail,
  trailing,
  onPress,
  last,
  detailTone = "tertiary",
  expanded,
}: {
  title: ReactNode;
  detail?: ReactNode | undefined;
  detailTone?: "tertiary" | "secondary";
  expanded?: boolean;
  trailing?: ReactNode | undefined;
  onPress?: (() => void) | undefined;
  last?: boolean | undefined;
}) {
  const { colors, name } = useExperienceTheme();
  // A short read-only fact sits on one line: label left, value right. Longer text or a tappable row keeps two lines.
  const inline = !onPress && !trailing && typeof detail === "string" && detail.length <= 42;
  // Never nest interactive elements: the row's press target closes before any
  // trailing content renders, so trailing IconAction buttons (edit/delete) are
  // siblings of the row pressable, never children (invalid nested <button> on web).
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space.gap,
        paddingVertical: onPress ? 4 : 8,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.borderSubtle,
      }}
    >
      <Pressable
        disabled={!onPress}
        onPress={onPress}
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityState={expanded===undefined?undefined:{expanded}}
        style={({ pressed }) => ({ flex: 1, minHeight: onPress ? 44 : 24, flexDirection: "row", alignItems: "center", gap: space.gap, opacity: pressed ? 0.7 : 1 })}
      >
        <View style={inline ? { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 } : { flex: 1, gap: 0 }}>
          {typeof title === "string" ? <T role={inline ? "body" : "bodyStrong"} tone={inline ? "secondary" : "primary"}>{title}</T> : title}
          {detail ? typeof detail === "string" ? <T role={inline ? "bodyStrong" : "caption"} tone={inline ? "primary" : detailTone} style={inline ? { textAlign: "right", flexShrink: 1 } : undefined}>{detail}</T> : detail : null}
        </View>
        {onPress && !trailing && expanded ? <NavIcon name="close" size={24} color={colors.textSecondary} cut={name === "light" ? "#FFFFFF" : "#252C35"}/> : null}
      </Pressable>
      {typeof trailing === "string" || typeof trailing === "number" ? <T role="data">{trailing}</T> : trailing}
    </View>
  );
}

/** A small inline action: plain underlined text, not a full-width button. For secondary actions that sit inside a row, such as View invoice. */
export function LinkAction({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={{ alignSelf: "flex-start", paddingVertical: 4 }}>
      <T role="caption" tone="primary" style={{ textDecorationLine: "underline" }}>{label}</T>
    </Pressable>
  );
}

export function Chip({ label, tone = "neutral", onDark, small }: { label: string; tone?: "neutral" | "accent" | "premium" | "danger"; onDark?: boolean; small?: boolean }) {
  const { colors, name } = useExperienceTheme();
  const c = onDark && tone !== "danger" ? "#FFFFFF" : tone === "accent" ? colors.textPrimary : tone === "premium" ? colors.premium : tone === "danger" ? colors.danger : colors.textSecondary;
  return (
    <View style={{ borderRadius: radius.pill, borderWidth: 1, borderColor: c, paddingHorizontal: small ? 8 : 8, paddingVertical: small ? 4 : 4, alignSelf: "flex-start", backgroundColor: name === "night" ? "rgba(255,255,255,0.08)" : "rgba(29,27,38,0.05)" }}>
      <T role="label" style={[{ color: c }, small ? { fontSize: 12, lineHeight: 16 } : null] as never}>
        {label}
      </T>
    </View>
  );
}

/** The page is on its way. The hall is already there, so only the shape of its panes waits, and only if it takes a moment. */
export function Loading({ label = "Loading", inside, tab }: { label?: string; /** A main page: it can be pulled down to load again while it is still waiting. */ tab?: boolean; /** Part of a page that already has its own header. */ inside?: boolean }) {
  const gutter = layout.screenInset, page = useRef<View>(null);
  const safeTop = (Platform.OS === "web" ? "env(safe-area-inset-top, 0px)" : 0) as unknown as number;
  useEffect(() => { const el = page.current as unknown as HTMLElement | null; if (Platform.OS === "web" && el && !inside) pageArrives(el); }, []);
  const wait = <><View style={OUT_OF_SIGHT}><T tone="secondary">{label}</T></View><Ghost height={72} /><Ghost height={132} />{inside ? null : <Ghost height={132} />}</>;
  if (inside) return <View accessibilityLiveRegion="polite" style={{ gap: 16 }}>{wait}</View>;
  return <Ambient><View ref={page} {...(tab && Platform.OS === "web" ? { dataSet: { page: "1", pull: "1" } } : {})} accessibilityLiveRegion="polite" style={{ flex: 1, paddingTop: safeTop }}>
    <View {...mv("wait")} style={{ paddingTop: 176 }}><Floor gutter={gutter} bottom={96} gap={metrics.sectionGap}>{wait}</Floor></View>
  </View></Ambient>;
}
/** Read out, not shown. */
const OUT_OF_SIGHT = { position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 } as const;

/** Explicit facts only. The caller owns wording and grouping; never split unknown text. */
export function InformationFacts({ items }: { items: { label?: string; text: string }[] }) {
  return <View style={{ gap: 16 }}>{items.map((item, i) => (
    <View key={i} style={{ minWidth: 0, gap: 4 }}>
      {item.label ? <T role="caption" tone="tertiary" style={{ fontSize: 12, lineHeight: 16 }}>{item.label}</T> : null}
      <T tone="secondary" style={{ fontSize: 14, lineHeight: 20 }}>{item.text}</T>
    </View>
  ))}</View>;
}

/** Compact status or retry panel. The route owns every action and its meaning. */
export function Notice({ title, body, facts, action }: { title: string; body?: string | undefined; facts?: { label?: string; text: string }[] | undefined; action?: ReactNode }) {
  const { colors } = useExperienceTheme();
  // One short button sits beside the words; anything longer goes below them.
  const props = isValidElement(action) && action.type === Button ? action.props as { label: string; icon?: string; hold?: boolean } : null;
  const beside = !!props && !props.hold && props.label.length <= (props.icon ? 12 : 16);
  return <View style={{ ...cardBox(colors), padding: 16, gap: 16 }}><View style={{ flexDirection: "row", alignItems: beside ? "center" : "flex-start", gap: 8 }}>
    <View style={{ width: 3, alignSelf: "stretch", borderRadius: 2, backgroundColor: colors.accent }} />
    <View style={{ flex: 1, minWidth: 0, gap: 0 }}><T role="bodyStrong">{title}</T>{facts?.length ? <InformationFacts items={facts} /> : body ? <T tone="secondary" style={{ fontSize: 14, lineHeight: 20 }}>{body}</T> : null}</View>
    {beside ? <View style={{ flexShrink: 0 }}>{action}</View> : null}
  </View>{beside ? null : action ?? null}</View>;
}

/** Themed text input on the glass kit: label above, data-safe styling. */
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  autoCapitalize = "sentences",
  keyboardType = "default",
  multiline = false,
  maxLength,
  error,
  onBlur,
  editable,
  autoFocus = false,
}: {
  onBlur?: (() => void) | undefined;
  /** Forwarded to the underlying TextInput: false blocks keyboard input on
   *  an already-focused field, which pointer-events alone cannot. */
  editable?: boolean | undefined;
  /** Ready to type as soon as it shows. */
  autoFocus?: boolean;
  error?: string | undefined;
  maxLength?: number;
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  keyboardType?: "default" | "numeric" | "email-address" | "phone-pad";
  multiline?: boolean;
}) {
  const { colors,name } = useExperienceTheme();
  const reduce=useReduceTransparency();
  return (
    <View style={{ gap: space.breath }}>
      <T role="caption" style={{ fontSize: 14, lineHeight: 20, fontWeight: "600" }}>{label}</T>
      <TextInput
        editable={editable}
        autoFocus={autoFocus}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        multiline={multiline}
        maxLength={maxLength}
        style={[
          textStyle("body"),
          {
            color: colors.textPrimary,
            ...(name === "light" ? { backgroundColor: stage.field } : { backgroundColor: material(name,"field",{reduce}).fallback, ...(Platform.OS === "web" ? material(name,"field",{reduce}).web as object : {}) }),
            borderWidth: 1,
            borderColor: error ? colors.danger : name === "light" ? stage.fieldEdge : colors.borderSubtle,
            borderRadius: 14,
            paddingHorizontal: 16,
            paddingVertical: 8,
            minHeight: multiline ? 104 : 48,
            textAlignVertical: multiline ? "top" : "auto",
          },
        ]}
      />
      {error ? <T role="caption" tone="danger">{error}</T> : null}
    </View>
  );
}

export { rupees } from "../lib/money";

/** Pulsing placeholder block for loading states. */
export function Skeleton({ height = 56, width = "100%" }: { height?: number; width?: number | `${number}%` }) {
  const { colors } = useExperienceTheme();
  const v = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 0.8, duration: 700, useNativeDriver: Platform.OS !== "web" }),
      Animated.timing(v, { toValue: 0.35, duration: 700, useNativeDriver: Platform.OS !== "web" }),
    ]));
    a.start();
    return () => a.stop();
  }, [v]);
  return <Animated.View style={{ height, width, borderRadius: 12, backgroundColor: colors.borderSubtle, opacity: v }} />;
}
