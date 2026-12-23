import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform } from "react-native";
import { nightGroundStyle, nightSurfaceStyle, floatScene } from "@autodeck/ui/theme";
import { Tabs } from "expo-router";
import { colors, floor, isNightPalette, phoneFont } from "@autodeck/ui";
import { PillTabBar } from "@autodeck/ui/native";
import { useWindowDimensions } from "react-native";
import { SideRail } from "../../components/SideRail";

// Five tabs in plain words: Today, Bays, New car, Find, Me. Everything else opens from these.
const TAB_ICON: Record<string, "home" | "bay" | "plus" | "search" | "profile"> = { index: "home", bays: "bay", walkin: "plus", lookup: "search", account: "profile" };


export default function StudioTabsLayout() {
  const { width } = useWindowDimensions();
  const wide = NightPlatform.OS === "web" && width >= 900;
  return (
    <Tabs
      backBehavior="history"
      tabBar={(props) => wide ? <SideRail state={props.state as never} navigation={props.navigation as never} /> : <PillTabBar state={props.state as never} descriptors={props.descriptors as never} navigation={props.navigation as never} icons={TAB_ICON} activeColor={isNightPalette ? "rgba(255,255,255,1)" : colors.textPrimary} inactiveColor={isNightPalette ? "rgba(255,255,255,0.55)" : "rgba(20,22,26,0.45)"} dark={isNightPalette} floating slim />}
      screenOptions={() => ({
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        headerStyle: { backgroundColor: "transparent" },
        headerShadowVisible: false,
        headerTitleStyle: { color: colors.textPrimary, fontWeight: "500", fontSize: phoneFont(22, 18), letterSpacing: -0.4 },
        // Same screen motion as the customer app: tabs cross-fade over 250ms.
        animation: "fade",
        transitionSpec: { animation: "timing", config: { duration: 250 } },
        sceneStyle: nightMaterial ? { backgroundColor: colors.background, ...(NightPlatform.OS === "web" ? floatScene(nightMaterial) : {}), ...(wide ? { paddingLeft: 252 } : {}) } : { backgroundColor: floor.ground, ...(wide ? { paddingLeft: 252 } : {}) },
      })}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Today", tabBarLabel: "Today", headerShown: false }}
      />
      <Tabs.Screen
        name="bays"
        options={{ title: "Bay Board", tabBarLabel: "Bays", headerShown: false }}
      />
      <Tabs.Screen
        name="walkin"
        // The New car screen draws its own single Back (steps back, then leaves), so no header here.
        options={{ title: "New car", tabBarLabel: "New car", headerShown: false }}
      />
      <Tabs.Screen
        name="lookup"
        options={{ title: "Find", tabBarLabel: "Find", headerShown: false }}
      />
      <Tabs.Screen
        name="account"
        options={{ title: "Me", tabBarLabel: "Me", headerShown: false }}
      />
      <Tabs.Screen name="pickups" options={{ title: "Pickup and drop", href: null, headerShown: false }} />
      <Tabs.Screen name="calendar" options={{ title: "Later days", href: null, headerShown: false }} />
      <Tabs.Screen name="expected" options={{ title: "Coming in", href: null, headerShown: false }} />
      <Tabs.Screen name="estimates" options={{ title: "Estimates", href: null, headerShown: false }} />
      <Tabs.Screen name="service-quotes" options={{ title: "Inspections", href: null, headerShown: false }} />
      <Tabs.Screen
        name="jobs"
        options={{ href: null, headerShown: false }} // sub-route, hidden from tab bar
      />
      <Tabs.Screen name="alerts" options={{ title: "Alerts", href: null, headerShown: false }} />
      <Tabs.Screen name="store-orders" options={{ title: "Store orders", href: null, headerShown: false }} />
      <Tabs.Screen name="check-in" options={{ title: "Check in", href: null, headerShown: false }} />
      <Tabs.Screen name="gift-check" options={{ title: "Check a gift", href: null, headerShown: false }} />
      <Tabs.Screen
        name="memberships"
        options={{ title: "Memberships", href: null, headerShown: false }}
      />
    </Tabs>
  );
}
