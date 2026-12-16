import { Pressable, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { T } from "./kit";
import { glassPane } from "../lib/glass-pane";
import type { YouCounts as Counts } from "../lib/you-counts";

/** You page counts strip (phase 3 design): three numbers, each opens Bills and visits. */
export function YouCounts({ counts, onPress }: { counts: Counts; onPress: () => void }) {
  const { colors, name } = useExperienceTheme();
  const cells: [string, number][] = [["Visits", counts.visits], ["Bills", counts.bills], ["Coming up", counts.upcoming]];
  return (
    <View style={{ ...glassPane(name === "light"), flexDirection: "row" }}>
      {cells.map(([label, n], i) => (
        <Pressable
          key={label}
          testID={`you-count-${label}`}
          accessibilityRole="button"
          accessibilityLabel={`${n} ${label}`}
          onPress={onPress}
          style={({ pressed }) => ({ flex: 1, alignItems: "center", paddingVertical: 14, gap: 2, borderLeftWidth: i === 0 ? 0 : 1, borderLeftColor: colors.borderSubtle, opacity: pressed ? 0.7 : 1 })}
        >
          <T role="title">{String(n)}</T>
          <T role="caption" tone="secondary" numberOfLines={1}>{label}</T>
        </Pressable>
      ))}
    </View>
  );
}
