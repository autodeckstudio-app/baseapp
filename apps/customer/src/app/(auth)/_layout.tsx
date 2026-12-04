import { Stack } from "expo-router";
import { useExperienceTheme } from "@autodeck/ui/native";

// Fixed start screen: without it the navigator may mount whichever route sorts first for a frame.
export const unstable_settings = { initialRouteName: "login" };

export default function AuthLayout() {
  const { colors } = useExperienceTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" }, animation: "fade", animationDuration: 180 }} />;
}
