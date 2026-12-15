// Customer tab bar: the shared standard bar (PillTabBar, see @autodeck/ui theme/tabbar.ts) with the official AD
// monogram as the centre Home item and the customer line icons. Consistency audit, 15 Dec 2026: one white bar with
// labels and an orange pill in all three apps (replaces the dark island of 19 Nov).
// It slides away while the page scrolls down and returns on scroll up.
import { useEffect, useRef } from "react";
import { Animated, Platform } from "react-native";
import { NavIcon, type NavIconName } from "./NavIcon";
import { AdMonogram } from "./AdMonogram";
import { PillTabBar } from "@autodeck/ui/native";
import { TAB_BAR, type IconName } from "@autodeck/ui/theme";
import { onNavCompact } from "../lib/nav-scroll";
import { useReduceMotion } from "../lib/reduce-motion";

type Route = { key: string; name: string };
type Props = {
  state: { index: number; routes: Route[] };
  descriptors: Record<string, { options: { href?: unknown; title?: string } }>;
  navigation: { navigate: (name: string, params?: object) => void; emit: (e: { type: "tabPress"; target: string; canPreventDefault: true }) => { defaultPrevented: boolean } };
  icons: Record<string, NavIconName>;
};

/** Distance the bar slides down to leave the screen while scrolling (bar height plus its gap and some shadow). */
const HIDE_Y = TAB_BAR.height + TAB_BAR.gap + 24;

export function RaisedTabBar({ state, descriptors, navigation, icons }: Props) {
  const t = useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  const compact = useRef(false);
  useEffect(() => {
    t.stopAnimation();
    if (reduce) t.setValue(0);
    const unsubscribe = onNavCompact((c) => {
      compact.current = c;
      t.stopAnimation();
      // Reduced motion keeps the bar in place rather than sliding it.
      if (reduce) { t.setValue(0); return; }
      Animated.timing(t, { toValue: c ? 1 : 0, duration: 250, useNativeDriver: Platform.OS !== "web" }).start();
    });
    return () => { unsubscribe(); t.stopAnimation(); };
  }, [t, reduce]);
  const lift = t.interpolate({ inputRange: [0, 1], outputRange: [0, HIDE_Y] });
  return (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, transform: [{ translateY: lift }] }}>
      <PillTabBar
        state={state}
        descriptors={descriptors}
        navigation={navigation}
        icons={icons as unknown as Record<string, IconName>}
        resetOnPress
        renderItem={(name, focused) =>
          name === "index"
            ? <AdMonogram theme="light" width={30} />
            : <NavIcon name={icons[name] ?? "services"} color={focused ? TAB_BAR.activeInk : TAB_BAR.inactiveInk} size={TAB_BAR.icon} filled={focused} cut={focused ? TAB_BAR.activePill : TAB_BAR.background} />}
      />
    </Animated.View>
  );
}
