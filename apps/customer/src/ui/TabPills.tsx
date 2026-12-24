import { stage } from "@autodeck/ui/tokens";
// Round tab pills: one row, never wrapped.
import { Pressable, Text, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";

export function TabPills<K extends string>({ tabs, value, onChange }: { tabs: Array<{ key: K; label: string }>; value: K; onChange: (k: K) => void }) {
  const { colors } = useExperienceTheme();
  const { name } = useExperienceTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "nowrap", padding: 2, gap: 2, borderRadius: 22, backgroundColor: name === "light" ? stage.silver : stage.chip, borderWidth: 1, borderColor: colors.borderSubtle }}>
      {tabs.map((t) => {
        const on = t.key === value;
        return <Pressable key={t.key} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={3} onPress={() => onChange(t.key)} style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 40, justifyContent: "center", alignItems: "center", borderRadius: 22, paddingHorizontal: 4, opacity: pressed ? 0.8 : 1, backgroundColor: on ? stage.onNight : "transparent", ...(on ? { shadowColor: stage.ink, shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } } : {}) })}>
          <Text numberOfLines={1} style={{ color: on ? stage.ink : colors.textSecondary, fontSize: 13, fontWeight: on ? "600" : "500" }}>{t.label}</Text>
        </Pressable>;
      })}
    </View>
  );
}
