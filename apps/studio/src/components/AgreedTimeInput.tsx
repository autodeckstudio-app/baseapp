import { createElement } from "react";
import { Platform, Text, TextInput, View } from "react-native";
import { colors, spacing, typography } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";

/** Date and time field for agreed pickup/drop times. India time. Uses the native picker on web and tablets, plain text elsewhere. */
export function AgreedTimeInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 12, fontWeight: "600", color: colors.textPrimary }}>{label}</Text>
      {Platform.OS === "web"
        ? createElement("input", {
            type: "datetime-local",
            value: value.replace(" ", "T"),
            step: 300,
            onChange: (e: { target: { value: string } }) => onChange(e.target.value),
            "aria-label": `${label}, India time`,
            style: { height: 46, minWidth: 0, width: "100%", boxSizing: "border-box", font: "inherit", fontSize: 16, padding: "0 14px", borderRadius: 14, border: `1.5px solid ${floor.fieldEdge}`, background: floor.onInk, color: colors.textPrimary },
          })
        : <TextInput value={value} onChangeText={onChange} placeholder="2026-10-12 16:30" placeholderTextColor={colors.textMuted} style={{ ...typography.caption, color: colors.textPrimary, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: spacing.sm, height: 44 }} />}
    </View>
  );
}
