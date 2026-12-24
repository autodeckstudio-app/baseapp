// Small pieces shared by the store screens: a choice pill, a quantity stepper and the picture for each shelf.
import { Pressable, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import type { StoreDepartment } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import type { FloatingObjectName } from "./FloatingObject";
import { T } from "./kit";

/** Items have no photos of their own yet, so each shelf shows its own object. */
export const SHELF_OBJECT: Record<StoreDepartment, FloatingObjectName> = { Scent: "gift", Clothing: "layers", Accessories: "garage", "Car care": "wash", Mods: "tools" };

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
  const btn = (text: string, a11y: string, next: number, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${a11y} ${label}`} disabled={off} onPress={() => onChange(next)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: off ? 0.35 : 1 }}>
      <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: stage.fieldEdge }}><T>{text}</T></View>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: -7 }}>
      {btn("\u2212", "Less", value - 1, value <= min)}
      <T style={{ minWidth: 18, textAlign: "center", fontWeight: "500" }}>{String(value)}</T>
      {btn("+", "More", value + 1, value >= max)}
    </View>
  );
}
