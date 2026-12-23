import { L } from "../lib/language";
import { Pressable, Text } from "react-native";
import { useRouter } from "expo-router";
import { colors } from "@autodeck/ui";

// One back control for every detail screen. Goes back when there is history,
// otherwise to the given fallback so a deep link can still step out. A screen with its
// own steps (walk-in) passes onPress so the one Back steps back first.
export function BackButton({ fallback = "/(tabs)", onPress }: { fallback?: string; onPress?: () => void }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={12}
      onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback as never)))}
      style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, paddingRight: 12 }}
    >
      <Text style={{ color: colors.textPrimary, fontSize: 28, lineHeight: 28, marginTop: -3 }}>‹</Text>
      <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: "600" }}><L>Back</L></Text>
    </Pressable>
  );
}
