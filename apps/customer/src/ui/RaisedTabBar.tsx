import { stage } from "@autodeck/ui/tokens";
import { useLang } from "../lib/i18n";
import { useSafeAreaInsets } from "react-native-safe-area-context";
// Customer tab bar: labelled controls on graphite, the AD mark in the centre, a small light over the open tab.
// The open tab's icon fills in as the light slides over it.
import { useSyncExternalStore } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { NavIcon, type NavIconName } from "./NavIcon";
import { Monogram, NAV_BAR, NavLamp, emitTabPressed, navGlass } from "@autodeck/ui/native";
import { navCovered, onNavCovered } from "../lib/nav-scroll";
import { mv } from "./touches";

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
  const activeKey = state.routes[state.index]?.key;
  const covered = useSyncExternalStore(onNavCovered, navCovered, navCovered);
  if (covered) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 0, right: 0, bottom: (Platform.OS === "web" ? "calc(8px + env(safe-area-inset-bottom))" : 8 + insets.bottom) as unknown as number, alignItems: "center", paddingHorizontal: 8 }}
    >
      <View style={{ width: "100%", maxWidth: 432 }}>
      <View style={{ flexDirection: "row", alignItems: "center", width: "100%", paddingHorizontal: NAV_BAR.side, ...navGlass(true), borderRadius: 18, backgroundColor: stage.night, borderWidth: 1, borderColor: stage.line }}>
        <NavLamp index={visible.findIndex((r) => r.key === activeKey)} count={visible.length} dark />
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
                // Switching tabs resumes their existing stack and scroll position.
                // Only an intentional second press on the selected tab returns to its root.
                if (!focused) {
                  navigation.navigate(route.name);
                  return;
                }
                navigation.navigate(route.name, { screen: "index", params: { cat: undefined, brand: undefined, need: undefined } });
                emitTabPressed(route.name);
              }}
              style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 48, alignItems: "center", justifyContent: "center", paddingVertical: 4, opacity: pressed ? 0.7 : 1 })}
            >
              {route.name === "index" ? (
                // AD monogram with no circle; a subtle orange glow appears only while Home is selected.
                <View style={[{ width: 44, height: 24, alignItems: "center", justifyContent: "center" }, focused && Platform.OS === "web" ? ({ filter: "drop-shadow(0 0 10px rgba(236,134,56,0.6))" } as object) : null, focused && Platform.OS !== "web" ? { shadowColor: "#EC8638", shadowOpacity: 0.6, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } } : null]}>
                  <Monogram />
                </View>
              ) : (
              <View style={{ width: 44, height: 24, borderRadius: 9999, alignItems: "center", justifyContent: "center" }}>
                <View {...mv("fade")} style={{ opacity: focused ? 0 : 1 }}><NavIcon name={icons[route.name] ?? "services"} color="rgba(255,255,255,0.75)" size={24} cut="#16181C" /></View>
                <View {...mv("fade")} style={{ position: "absolute", opacity: focused ? 1 : 0, transform: [{ scale: focused ? 1 : 0.7 }] }}><NavIcon name={icons[route.name] ?? "services"} color={stage.ember} size={24} filled cut="#16181C" /></View>
              </View>
              )}
              <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, maxWidth: "100%", color: focused ? stage.word : stage.softOnNight, fontWeight: focused ? "700" : "500" }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      </View>
    </View>
  );
}
