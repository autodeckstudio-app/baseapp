import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform, View } from "react-native";
import { nightGroundStyle, nightSurfaceStyle } from "@autodeck/ui/theme";
import { Stack } from "expo-router";
import { colors } from "@autodeck/ui";
import { BackButton } from "../../../components/BackButton";

export default function JobsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: "transparent" },
        headerShadowVisible: false,
        headerTitleStyle: { color: colors.textPrimary, fontWeight: "700" },
        headerTintColor: colors.accent,
        headerBackVisible: false,
        headerLeft: () => <View style={{ paddingLeft: 16 }}><BackButton fallback="/(tabs)" /></View>,
        contentStyle: { backgroundColor: "transparent" },
      }}
    >
      <Stack.Screen name="[id]" options={{ title: "Job" }} />
      <Stack.Screen name="arrive/[jobId]" options={{ title: "Car is here" }} />
      <Stack.Screen name="inspection/[jobId]" options={{ title: "Inspection" }} />
      <Stack.Screen name="messages/[jobId]" options={{ title: "Messages" }} />
    </Stack>
  );
}
