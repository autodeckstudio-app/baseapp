import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform } from "react-native";
import { nightGroundStyle, nightSurfaceStyle, floatScene } from "@autodeck/ui/theme";
import { Tabs } from "expo-router";
import { colors, isNightPalette, phoneFont } from "@autodeck/ui";
import { PillTabBar } from "@autodeck/ui/native";
import { useWindowDimensions } from "react-native";
import { SideRail } from "../../components/SideRail";

// Five tabs in plain words: Today, Bays, New job, Find, Me. Everything else opens from these.
const TAB_ICON: Record<string, "home" | "bay" | "plus" | "search" | "profile"> = { index: "home", bays: "bay", walkin: "plus", lookup: "search", account: "profile" };

const TAB_LABEL: Record<string, string> = { index: "Today", bays: "Bays", walkin: "New job", lookup: "Find", account: "Me" };

export default function StudioTabsLayout() {
  const { width } = useWindowDimensions();
  const wide = NightPlatform.OS === "web" && width >= 900;
  return (
    <Tabs
      backBehavior="history"
      tabBar={(props) => wide ? <SideRail state={props.state as never} navigation={props.navigation as never} /> : <PillTabBar state={props.state as never} descriptors={props.descriptors as never} navigation={props.navigation as never} icons={TAB_ICON} labels={TAB_LABEL} activeColor={colors.accent} inactiveColor={colors.textMuted} dark={isNightPalette} floating />}
      screenOptions={() => ({
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        headerStyle: { backgroundColor: "transparent" },
        headerShadowVisible: false,
        // One page title (consistency audit, 15 Dec 2026): Montserrat 600, 22px on phone, 26px wider.
        headerTitleStyle: { color: colors.textPrimary, fontFamily: "Montserrat, Inter, system-ui, sans-serif", fontWeight: "600", fontSize: phoneFont(26, 22), letterSpacing: -0.3 },
        // Same screen motion as the customer app: tabs cross-fade over 250ms.
        animation: "fade",
        transitionSpec: { animation: "timing", config: { duration: 250 } },
        sceneStyle: nightMaterial ? { backgroundColor: colors.background, ...(NightPlatform.OS === "web" ? floatScene(nightMaterial) : {}), ...(wide ? { paddingLeft: 252 } : {}) } : { backgroundColor: "#FFFFFF", ...(wide ? { paddingLeft: 252 } : {}) },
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
        // The New job screen draws its own single Back (steps back, then leaves), so no header here.
        options={{ title: "New job", tabBarLabel: "New job", headerShown: false }}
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
      <Tabs.Screen name="expected" options={{ title: "Expected cars", href: null, headerShown: false }} />
      <Tabs.Screen name="estimates" options={{ title: "Estimates", href: null, headerShown: false }} />
      <Tabs.Screen name="service-quotes" options={{ title: "Garage inspections", href: null, headerShown: false }} />
      <Tabs.Screen
        name="jobs"
        options={{ href: null, headerShown: false }} // sub-route, hidden from tab bar
      />
      <Tabs.Screen
        name="memberships"
        options={{ title: "Memberships", href: null, headerShown: false }}
      />
    </Tabs>
  );
}
