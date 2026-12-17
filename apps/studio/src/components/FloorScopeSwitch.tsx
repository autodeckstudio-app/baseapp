// "Studio team | Everyone": each person sees their own team first. Shown only to people whose team is studio or garage.
import { Pressable, Text, View } from "react-native";
import { colors, floor } from "@autodeck/ui";
import { STAFF_TEAM_LABEL, type StaffTeam } from "@autodeck/core";

export function FloorScopeSwitch({ team, showAll, onChange }: { team: StaffTeam | null; showAll: boolean; onChange: (all: boolean) => void }) {
  if (!team || team === "both") return null;
  const opt = (label: string, on: boolean, all: boolean) => (
    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(all)}
      style={{ flex: 1, minHeight: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.surface : "transparent", ...(on ? ({ boxShadow: "0 2px 6px rgba(0,0,0,.10)" } as object) : {}) }}>
      <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "600", color: on ? colors.textPrimary : colors.textMuted }}>{label}</Text>
    </Pressable>
  );
  return (
    <View accessibilityLabel="Which cars to show" style={{ flexDirection: "row", width: "100%", padding: 4, borderRadius: 24, backgroundColor: floor.track }}>
      {opt(`${STAFF_TEAM_LABEL[team]} team`, !showAll, false)}
      {opt("Everyone", showAll, true)}
    </View>
  );
}
