import { Pressable, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { cardBox } from "../lib/metrics";
import { T } from "./kit";
import type { YouCounts as Counts } from "../lib/you-counts";

/** You page counts strip (phase 3 design): three numbers, each opens Bills and visits. */
export function YouCounts({ counts, onPress }: { counts: Counts; onPress: () => void }) {
  const { colors } = useExperienceTheme();
  const cells: [string, number][] = [["Visits", counts.visits], ["Bills", counts.bills], ["Coming up", counts.upcoming]];
  return (
    <View style={{ ...cardBox(colors), flexDirection: "row", paddingVertical: 8 }}>
      {cells.map(([label, n], i) => (
        <Pressable
          key={label}
          testID={`you-count-${label}`}
          accessibilityRole="button"
          accessibilityLabel={`${n} ${label}`}
          onPress={onPress}
          style={({ pressed }) => ({ flex: 1, alignItems: "center", paddingVertical: 2, minHeight: 44, borderLeftWidth: i === 0 ? 0 : 1, borderLeftColor: colors.borderSubtle, opacity: pressed ? 0.7 : 1 })}
        >
          <T role="heading">{String(n)}</T>
          <T role="caption" tone="secondary" numberOfLines={1}>{label}</T>
        </Pressable>
      ))}
    </View>
  );
}
