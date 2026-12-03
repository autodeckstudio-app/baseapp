// "Garage floor | All" switch. Shown only to people whose team is studio or garage.
import { Pressable, Text, View } from "react-native";
import { colors, spacing, typography } from "@autodeck/ui";
import { STAFF_TEAM_LABEL, type StaffTeam } from "@autodeck/core";

export function FloorScopeSwitch({ team, showAll, onChange }: { team: StaffTeam | null; showAll: boolean; onChange: (all: boolean) => void }) {
  if (!team || team === "both") return null;
  const opt = (label: string, on: boolean, all: boolean) => (
    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(all)} style={{ minHeight: 40, paddingHorizontal: spacing.md, borderRadius: 999, justifyContent: "center", backgroundColor: on ? colors.textPrimary : "transparent" }}>
      <Text style={{ ...typography.captionMedium, color: on ? colors.background : colors.textPrimary }}>{label}</Text>
    </Pressable>
  );
  return (
    <View accessibilityLabel="Which cars to show" style={{ flexDirection: "row", alignSelf: "flex-start", padding: 3, gap: 2, borderRadius: 999, borderWidth: 1, borderColor: colors.border }}>
      {opt(`${STAFF_TEAM_LABEL[team]} floor`, !showAll, false)}
      {opt("All", showAll, true)}
    </View>
  );
}
