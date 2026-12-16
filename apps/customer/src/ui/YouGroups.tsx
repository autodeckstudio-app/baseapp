import { Pressable, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { Kicker, Pane, T } from "./kit";
import { NavIcon, type NavIconName } from "./NavIcon";

export type YouRowItem = { key: string; title: string; value?: string | undefined; icon: NavIconName; onPress: () => void };
export type YouGroup = { title: string; rows: YouRowItem[] };

/** You page groups (phase 3 design): a title, then plain rows with an icon, a name and a short value. */
export function YouGroups({ groups }: { groups: YouGroup[] }) {
  const { colors } = useExperienceTheme();
  return (
    <View style={{ gap: 18 }}>
      {groups.map((g) => (
        <View key={g.title} style={{ gap: 8 }}>
          <Kicker>{g.title}</Kicker>
          <Pane pad="none" style={{ paddingHorizontal: 16 }}>
            {g.rows.map((r, i) => (
              <Pressable
                key={r.key}
                testID={`you-${r.key}`}
                accessibilityRole="button"
                accessibilityLabel={r.value ? `${r.title}. ${r.value}` : r.title}
                onPress={r.onPress}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56, borderBottomWidth: i === g.rows.length - 1 ? 0 : 1, borderBottomColor: colors.borderSubtle, opacity: pressed ? 0.7 : 1 })}
              >
                <NavIcon name={r.icon} size={20} color={colors.textSecondary} cut={colors.surface} />
                <T role="bodyStrong" style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>{r.title}</T>
                {r.value ? <T role="caption" tone="secondary" numberOfLines={1}>{r.value}</T> : null}
                <NavIcon name="proceed" size={16} color={colors.textTertiary} cut={colors.surface} />
              </Pressable>
            ))}
          </Pane>
        </View>
      ))}
    </View>
  );
}
