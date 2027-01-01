// A small round choice that switches on and off by itself. Several can be on at once.
import { Pressable, Text } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { stage } from "@autodeck/ui/tokens";

export function Toggle({ label, spoken, on, onPress }: { label: string; spoken: string; on: boolean; onPress: () => void }) {
  const { colors } = useExperienceTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={spoken} aria-checked={on} accessibilityState={{ checked: on }} hitSlop={3} onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 40, borderRadius: 24, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: on ? stage.ember : colors.borderSubtle, backgroundColor: on ? stage.ember : "transparent", opacity: pressed ? 0.7 : 1 })}>
      <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: on ? "600" : "500", color: on ? stage.black : colors.textSecondary }}>{label}</Text>
    </Pressable>
  );
}
