import type { ReactNode } from "react";
import { Pressable, View, Text, Platform } from "react-native";
import { Icon } from "./Icon.js";
import type { IconName } from "../theme/icons.js";
import { TAB_BAR } from "../theme/tabbar.js";
import { emitTabPressed } from "./tabBus.js";
import { useHideOnScroll } from "./hide-on-scroll.js";

type Route = { key: string; name: string };
type Props = {
  state: { index: number; routes: Route[] };
  descriptors: Record<string, { options: { href?: unknown; title?: string; tabBarAccessibilityLabel?: string } }>;
  navigation: { navigate: (name: string, params?: object) => void; emit: (e: { type: "tabPress"; target: string; canPreventDefault: true }) => { defaultPrevented: boolean } };
  icons: Record<string, IconName>;
  /** Kept for callers; the standard bar always uses TAB_BAR inks. */
  activeColor?: string;
  inactiveColor?: string;
  badges?: Record<string, boolean>;
  /** Kept for callers; the standard bar is white in every theme. */
  dark?: boolean;
  /** Every press returns the tab to its first screen and the top. */
  resetOnPress?: boolean;
  /** Visible name under each icon, keyed by route name (falls back to the screen title). */
  labels?: Record<string, string>;
  compact?: boolean;
  floating?: boolean; // true = overlay the screen (absolute), false = sits in the layout
  /** Optional custom content for a route's item (customer: the AD monogram for Home). */
  renderItem?: (routeName: string, focused: boolean) => ReactNode;
  /** Web: slide the floating bar away on scroll down, back on scroll up (default on when floating). */
  hideOnScroll?: boolean;
};

const web = Platform.OS === "web";
const bottom = (web ? `calc(${TAB_BAR.gap}px + env(safe-area-inset-bottom))` : TAB_BAR.gap) as unknown as number;

/** The standard tab bar (see theme/tabbar.ts): white, labelled, orange pill on the active item. */
export function PillTabBar({ state, descriptors, navigation, icons, badges, labels, floating = false, resetOnPress = false, renderItem, hideOnScroll = floating }: Props) {
  const hidden = useHideOnScroll(hideOnScroll);
  const visible = state.routes.filter((r) => descriptors[r.key]?.options.href !== null && icons[r.name]);
  return (
    <View
      style={{
        position: floating ? "absolute" : "relative",
        left: floating ? TAB_BAR.inset : undefined,
        right: floating ? TAB_BAR.inset : undefined,
        bottom: floating ? bottom : undefined,
        marginHorizontal: floating || web ? 0 : TAB_BAR.inset,
        marginBottom: floating ? 0 : bottom,
        ...(web ? ({ maxWidth: TAB_BAR.maxWidth, boxShadow: TAB_BAR.shadow, transition: "transform 250ms cubic-bezier(0.22, 1, 0.36, 1)", transform: hidden ? `translateY(${TAB_BAR.height + TAB_BAR.gap + 24}px)` : "none", ...(floating ? { marginLeft: "auto", marginRight: "auto" } : { width: `calc(100% - ${TAB_BAR.inset * 2}px)`, alignSelf: "center" }) } as object) : { shadowColor: "#16181C", shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 6 }),
        height: TAB_BAR.height,
        borderRadius: TAB_BAR.radius,
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: TAB_BAR.background,
        borderWidth: 1,
        borderColor: TAB_BAR.border,
        paddingHorizontal: 6,
      }}
    >
      {visible.map((route) => {
        const focused = state.routes[state.index]?.key === route.key;
        const title = descriptors[route.key]?.options.title ?? route.name;
        const label = labels?.[route.name] ?? title;
        const ink = focused ? TAB_BAR.activeInk : TAB_BAR.inactiveInk;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityLabel={title}
            accessibilityState={focused ? { selected: true } : {}}
            onPress={() => {
              const ev = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (ev.defaultPrevented) return;
              if (resetOnPress) {
                navigation.navigate(route.name, { screen: "index", params: { cat: undefined, brand: undefined, need: undefined } });
                emitTabPressed(route.name);
              } else if (!focused) navigation.navigate(route.name);
            }}
            style={({ pressed }) => ({ flex: 1, minWidth: 0, height: TAB_BAR.height, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
          >
            <View style={{ width: "92%", maxWidth: 76, height: 52, borderRadius: TAB_BAR.itemRadius, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: focused ? TAB_BAR.activePill : "transparent", ...(web ? ({ transition: "background-color 150ms ease" } as object) : {}) }}>
              {renderItem?.(route.name, focused) ?? <Icon name={icons[route.name] ?? "home"} color={ink} size={TAB_BAR.icon} filled={focused} mono={!focused} />}
              <Text numberOfLines={1} style={{ fontSize: TAB_BAR.label, lineHeight: 16, fontWeight: focused ? "700" : "500", color: ink }}>{label}</Text>
              {badges?.[route.name] ? <View style={{ position: "absolute", top: 4, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: "#E5484D", borderWidth: 2, borderColor: TAB_BAR.background }} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
