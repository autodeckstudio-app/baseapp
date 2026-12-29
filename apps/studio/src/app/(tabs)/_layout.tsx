import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform } from "react-native";
import { floatScene } from "@autodeck/ui/theme";
import { Tabs, useSegments } from "expo-router";
import { colors, floor, isNightPalette, phoneFont } from "@autodeck/ui";
import { PillTabBar } from "@autodeck/ui/native";
import { useWindowDimensions } from "react-native";
import { SideRail } from "../../components/SideRail";

// The bar stays on every page. It makes way only while a car is being taken in or checked, one step after another.
const STEPS: ReadonlySet<string> = new Set(["walkin", "arrive", "inspection"]);
// Four icons: Today (our monogram), Floor, Find, Me. Everything else opens from these.
const TAB_ICON: Record<string, "monogram" | "floor" | "find" | "me"> = { index: "monogram", bays: "floor", lookup: "find", account: "me" };


export default function StudioTabsLayout() {
  const { width } = useWindowDimensions();
  const inSteps = (useSegments() as string[]).some((s) => STEPS.has(s));
  const wide = NightPlatform.OS === "web" && width >= 900;
  return (
    <Tabs
      backBehavior="history"
      tabBar={(props) => wide ? <SideRail state={props.state as never} navigation={props.navigation as never} /> : inSteps ? null : <PillTabBar state={props.state as never} descriptors={props.descriptors as never} navigation={props.navigation as never} icons={TAB_ICON} activeColor={isNightPalette ? "rgba(255,255,255,1)" : colors.textPrimary} inactiveColor={isNightPalette ? "rgba(255,255,255,0.55)" : "rgba(20,22,26,0.45)"} dark={isNightPalette} floating slim />}
      screenOptions={() => ({
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        headerStyle: { backgroundColor: "transparent" },
        headerShadowVisible: false,
        headerTitleStyle: { color: colors.textPrimary, fontWeight: "500", fontSize: phoneFont(22, 18), letterSpacing: -0.4 },
        // Same screen motion as the customer app: tabs cross-fade over 250ms.
        animation: "fade",
        transitionSpec: { animation: "timing", config: { duration: 250 } },
        sceneStyle: nightMaterial ? { backgroundColor: colors.background, ...(NightPlatform.OS === "web" ? floatScene(nightMaterial) : {}), ...(wide ? { paddingLeft: 96 } : {}) } : { backgroundColor: floor.ground, ...(wide ? { paddingLeft: 96 } : {}) },
      })}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Today", tabBarLabel: "Today", headerShown: false }}
      />
      <Tabs.Screen
        name="bays"
        options={{ title: "Floor", tabBarLabel: "Floor", headerShown: false }}
      />
      <Tabs.Screen
        name="walkin"
        // Opens from Floor, Find and a quiet Today. It draws its own single Back (steps back, then leaves), so no header here.
        options={{ title: "New car", href: null, headerShown: false }}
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
      <Tabs.Screen name="estimates" options={{ title: "Estimates", href: null, headerShown: false }} />
      <Tabs.Screen name="service-quotes" options={{ title: "Inspections", href: null, headerShown: false }} />
      <Tabs.Screen
        name="jobs"
        options={{ href: null, headerShown: false }} // sub-route, hidden from tab bar
      />
      <Tabs.Screen name="alerts" options={{ title: "Alerts", href: null, headerShown: false }} />
      <Tabs.Screen name="store-orders" options={{ title: "Store orders", href: null, headerShown: false }} />
      <Tabs.Screen
        name="memberships"
        options={{ title: "Memberships", href: null, headerShown: false }}
      />
    </Tabs>
  );
}
