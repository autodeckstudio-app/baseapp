// Last look before a car is marked ready to give back. All boxes must be ticked first.
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { colors, spacing, typography } from "@autodeck/ui";

const CHECKS = ["Car is washed and dried", "Inside is clean, no tools left", "After photos are taken", "Customer's things are back in the car"];

export function FinalChecklist({ onChange }: { onChange: (allDone: boolean) => void }) {
  const [done, setDone] = useState<boolean[]>(CHECKS.map(() => false));
  const toggle = (i: number) => {
    const next = done.map((d, k) => (k === i ? !d : d));
    setDone(next);
    onChange(next.every(Boolean));
  };
  return (
    <View accessibilityLabel="Final check" style={{ gap: spacing.xs, marginBottom: spacing.md }}>
      <Text style={{ ...typography.title, color: colors.textPrimary }}>Final check</Text>
      {CHECKS.map((label, i) => (
        <Pressable key={label} accessibilityRole="checkbox" accessibilityState={{ checked: done[i] }} onPress={() => toggle(i)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: done[i] ? colors.textPrimary : colors.border, backgroundColor: done[i] ? colors.divider : "transparent", alignItems: "center", justifyContent: "center" }}>
            {done[i] ? <Text style={{ color: colors.textPrimary, fontWeight: "700" }}>✓</Text> : null}
          </View>
          <Text style={{ ...typography.body, color: colors.textPrimary, flex: 1 }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
