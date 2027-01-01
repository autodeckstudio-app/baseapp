// Customer tabs: Bookings, Services, Home (centre, AD monogram), Garage, You. One tab per
// journey: book (Services), track and pay (Bookings), car and papers (Garage).
// Membership, notifications and approvals are nested routes with a back bar.
import { createElement } from "react";
import { Platform, View } from "react-native";
import { Tabs } from "expo-router";
import { useExperienceTheme } from "@autodeck/ui/native";
import { RaisedTabBar } from "../../ui/RaisedTabBar";

const TAB_ICON: Record<string, "home" | "services" | "bookings" | "garage" | "profile"> = { index: "home", catalogue: "services", bookings: "bookings", garage: "garage", profile: "profile" };

// Fixed start screen: without it the navigator may mount whichever route sorts first for a frame.
export const unstable_settings = { initialRouteName: "index" };

export default function TabsLayout() {
  const { colors } = useExperienceTheme();
  return (
    <View style={{ flex: 1 }}>
    <Tabs backBehavior="history"
      tabBar={(props) => <>{Platform.OS === "web" ? createElement("div", { id: "ad-leaving", "aria-hidden": true, style: { position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" } }) : null}<RaisedTabBar state={props.state as never} descriptors={props.descriptors as never} navigation={props.navigation as never} icons={TAB_ICON} /></>}
      screenOptions={() => ({
        headerShown: false,
        sceneStyle: { backgroundColor: "transparent" },
        // The hall stays; the pages over it come and go by themselves (lib/page-move.ts).
        animation: "none",
        // Keep visited tabs mounted: the default detaches them, which throws away
        // scroll position, so Back would land on the top of the page again.
        detachInactiveScreens: false,
      })}
    >
      <Tabs.Screen name="bookings" options={{ title: "Bookings" }} />
      <Tabs.Screen name="catalogue" options={{ title: "Services" }} />
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="garage" options={{ title: "My cars" }} />
      <Tabs.Screen name="profile" options={{ title: "You" }} />
      <Tabs.Screen name="membership" options={{ href: null }} />
      <Tabs.Screen name="book" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen name="approvals" options={{ href: null }} />
      <Tabs.Screen name="visit" options={{ href: null }} />
      <Tabs.Screen name="quote-request" options={{ href: null }} />
      <Tabs.Screen name="quotes" options={{ href: null }} />
      <Tabs.Screen name="help" options={{ href: null }} />
      <Tabs.Screen name="settings" options={{ href: null }} />
      <Tabs.Screen name="licence" options={{ href: null }} />
      <Tabs.Screen name="repairs" options={{ href: null }} />
      <Tabs.Screen name="checkup" options={{ href: null }} />
      <Tabs.Screen name="messages" options={{ href: null }} />
      <Tabs.Screen name="gifts" options={{ href: null }} />
      <Tabs.Screen name="studio" options={{ href: null }} />
      <Tabs.Screen name="invoice" options={{ href: null }} />
      <Tabs.Screen name="cars" options={{ href: null }} />
      <Tabs.Screen name="store" options={{ href: null }} />
      <Tabs.Screen name="offers" options={{ href: null }} />
      <Tabs.Screen name="search" options={{ href: null }} />
    </Tabs>
    </View>
  );
}
