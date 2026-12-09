import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform, View } from "react-native";
import { nightGroundStyle, nightSurfaceStyle } from "@autodeck/ui/theme";
import { Stack } from "expo-router";
import { colors } from "@autodeck/ui";
import { BackButton } from "../../../components/BackButton";

export default function LookupLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: "transparent" },
        headerShadowVisible: false,
        headerTitleStyle: { color: colors.textPrimary, fontWeight: "700" },
        headerTintColor: colors.accent,
        headerBackVisible: false,
        headerLeft: () => <View style={{ paddingLeft: 16 }}><BackButton fallback="/(tabs)/lookup" /></View>,
        contentStyle: { backgroundColor: "transparent" },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Lookup", headerShown: false }} />
      <Stack.Screen name="customer/[id]" options={{ title: "Customer" }} />
      <Stack.Screen name="vehicle/[id]" options={{ title: "Vehicle" }} />
    </Stack>
  );
}
