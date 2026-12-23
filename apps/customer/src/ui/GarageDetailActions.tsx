import { Pressable, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { floor } from "@autodeck/ui/tokens";
import { NavIcon } from "./NavIcon";

/** Two small icon buttons beside the car's name: edit, and remove. Removal is still confirmed by the caller. */
export function GarageDetailActions({ onEdit, onRemove }: { onEdit: () => void; onRemove: () => void }) {
  const { name, colors } = useExperienceTheme();
  const back = name === "light" ? floor.track : colors.surfaceElevated;
  const actions = [{ label: "Edit vehicle", icon: "edit", press: onEdit, ink: colors.textPrimary }, { label: "Remove from garage", icon: "delete", press: onRemove, ink: colors.danger }] as const;
  return <View testID="garage-detail-actions" style={{ flexDirection: "row", marginRight: -4 }}>
    {actions.map((a) => <Pressable key={a.label} accessibilityRole="button" accessibilityLabel={a.label} onPress={a.press} style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: back, alignItems: "center", justifyContent: "center" }}><NavIcon name={a.icon} size={17} cut={back} color={a.ink} /></View>
    </Pressable>)}
  </View>;
}
