import { View } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../hooks/useAuth";
import { requireSignIn } from "../lib/require-sign-in";
import { useExperienceTheme } from "@autodeck/ui/native";
import { Button, T } from "./kit";

/**
 * Shown to signed-out visitors while they browse services. Prices are public;
 * signing in (Google) is only needed to book, and lets the app price for their car.
 */
export function GuestBar() {
  const auth = useAuth();
  const router = useRouter();
  const { colors } = useExperienceTheme();
  if (auth.status !== "unauthenticated") return null;
  return (
    <View testID="guest-bar" accessibilityRole="summary" style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSubtle, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, marginHorizontal: 16, marginTop: 8, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T role="bodyStrong">Browsing as a guest</T>
        <T role="caption" tone="secondary">Starting prices shown. Sign in to book and see the price for your car.</T>
      </View>
      <Button label="Sign in" onPress={() => requireSignIn(router)} style={{ marginTop: 0, minHeight: 44, paddingHorizontal: 18 }} />
    </View>
  );
}
