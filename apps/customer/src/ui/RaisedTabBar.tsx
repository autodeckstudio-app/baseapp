import { useLang } from "../lib/i18n";
import { useSafeAreaInsets } from "react-native-safe-area-context";
// Customer tab bar: icons only on white glass, the AD mark in the centre, a small light over the open tab.
// The open tab's icon fills in as the light slides over it.
import { useEffect, useState, useSyncExternalStore } from "react";
import { Platform, Pressable, View } from "react-native";
import { NavIcon, type NavIconName } from "./NavIcon";
import { Monogram, NAV_BAR, NavLamp, emitTabPressed, navGlass } from "@autodeck/ui/native";
import { navCovered, onNavCovered } from "../lib/nav-scroll";
import { headFor } from "../lib/world-state";
import type { Spot } from "../lib/world-space";
import { stage } from "@autodeck/ui/tokens";
import { mv } from "./touches";

const SPOT: Record<string, Spot> = { index: "home", catalogue: "service", garage: "cars", bookings: "quiet", profile: "quiet" };

type Route = { key: string; name: string };
type Props = {
  state: { index: number; routes: Route[] };
  descriptors: Record<string, { options: { href?: unknown; title?: string } }>;
  navigation: { navigate: (name: string, params?: object) => void; emit: (e: { type: "tabPress"; target: string; canPreventDefault: true }) => { defaultPrevented: boolean } };
  icons: Record<string, NavIconName>;
};

export function RaisedTabBar({ state, descriptors, navigation, icons }: Props) {
  const { t: word } = useLang();
  const insets = useSafeAreaInsets();
  const visible = state.routes.filter((r2) => descriptors[r2.key]?.options.href !== null && icons[r2.name]);
  const openKey = state.routes[state.index]?.key;
  // The light and the camera leave with the finger; the page follows one frame later.
  const [going, setGoing] = useState<string | null>(null), activeKey = going ?? openKey;
  useEffect(() => { setGoing(null); }, [openKey]);
  const covered = useSyncExternalStore(onNavCovered, navCovered, navCovered);
  if (covered) return null;
  return (
    <View
      {...(Platform.OS === "web" ? { dataSet: { tabsBar: "1" } } : {})}
      pointerEvents="box-none"
      style={{ position: "absolute", left: 0, right: 0, bottom: (Platform.OS === "web" ? "calc(8px + env(safe-area-inset-bottom))" : 8 + insets.bottom) as unknown as number, alignItems: "center", paddingHorizontal: 32 }}
    >
      <View style={{ width: "100%", maxWidth: 360 }}>
      <View style={{ flexDirection: "row", alignItems: "center", width: "100%", paddingHorizontal: NAV_BAR.side, ...navGlass(true) }}>
        <NavLamp index={visible.findIndex((r) => r.key === activeKey)} count={visible.length} dark={false} beam={false} />
        {visible.map((route) => {
          const focused = activeKey === route.key;
          const label = word(descriptors[route.key]?.options.title ?? route.name);
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={focused ? { selected: true } : {}}
              onPress={() => {
                const ev = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (ev.defaultPrevented) return;
                const open = () => { navigation.navigate(route.name, { screen: "index", params: { cat: undefined, brand: undefined, need: undefined } }); emitTabPressed(route.name); };
                if (Platform.OS !== "web" || route.key === openKey) { open(); return; }
                setGoing(route.key); headFor(SPOT[route.name] ?? "quiet");
                requestAnimationFrame(() => { setTimeout(open); });
              }}
              style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 44, alignItems: "center", justifyContent: "center", paddingVertical: 4, opacity: pressed ? 0.7 : 1 })}
            >
              {route.name === "index" ? (
                // AD monogram with no circle; a subtle orange glow appears only while Home is selected.
                <View style={[{ width: 48, height: 32, alignItems: "center", justifyContent: "center" }, focused && Platform.OS === "web" ? ({ filter: "none" } as object) : null, focused && Platform.OS !== "web" ? { shadowColor: "#EC8638", shadowOpacity: 0.6, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } } : null]}>
                  <Monogram ink={stage.onNight} />
                </View>
              ) : (
              <View style={{ width: 48, height: 32, borderRadius: 9999, alignItems: "center", justifyContent: "center" }}>
                <View {...mv("fade")} style={{ opacity: focused ? 0 : 1 }}><NavIcon name={icons[route.name] ?? "services"} color={stage.dimOnNight} size={24} cut={stage.night} /></View>
                <View {...mv("fade")} style={{ position: "absolute", opacity: focused ? 1 : 0, transform: [{ scale: focused ? 1 : 0.7 }] }}><NavIcon name={icons[route.name] ?? "services"} color={stage.onNight} size={24} filled cut={stage.night} /></View>
              </View>
              )}
            </Pressable>
          );
        })}
      </View>
      </View>
    </View>
  );
}
