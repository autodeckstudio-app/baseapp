// Small pieces shared by the store screens: a choice pill and a quantity stepper.
import { Pressable, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { T } from "./kit";

export function ChoicePill({ label, on, disabled, onPress, role = "radio" }: { label: string; on: boolean; disabled?: boolean; onPress: () => void; role?: "radio" | "checkbox" }) {
  const { colors } = useExperienceTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === "radio" ? { selected: on, disabled: !!disabled } : { checked: on, disabled: !!disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: "center", borderWidth: 1, opacity: disabled ? 0.45 : 1, borderColor: on ? colors.textPrimary : colors.borderSubtle, backgroundColor: on ? colors.textPrimary : colors.surface }}
    >
      <T role="bodyStrong" numberOfLines={1} style={{ color: on ? colors.surface : colors.textPrimary }}>{label}</T>
    </Pressable>
  );
}

export function Stepper({ value, min = 1, max = 10, onChange, label }: { value: number; min?: number; max?: number; onChange: (n: number) => void; label: string }) {
  const { colors } = useExperienceTheme();
  const btn = (text: string, a11y: string, next: number, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${a11y} ${label}`} disabled={off} onPress={() => onChange(next)} hitSlop={6}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.borderSubtle, opacity: off ? 0.4 : 1 }}>
      <T role="bodyStrong">{text}</T>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {btn("−", "Less", value - 1, value <= min)}
      <T role="bodyStrong" style={{ minWidth: 20, textAlign: "center" }}>{String(value)}</T>
      {btn("+", "More", value + 1, value >= max)}
    </View>
  );
}
