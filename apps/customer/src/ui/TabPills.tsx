import { stage } from "@autodeck/ui/tokens";
// Round tab pills: one row, never wrapped.
import { Pressable, Text, View } from "react-native";
import { here, mark } from "./touches";
import { useExperienceTheme } from "@autodeck/ui/native";

export function TabPills<K extends string>({ tabs, value, onChange, still }: { /** A form is open under the tabs: a side swipe leaves them alone. */ still?: boolean; tabs: Array<{ key: K; label: string }>; value: K; onChange: (k: K) => void }) {
  const { colors } = useExperienceTheme();
  const { name } = useExperienceTheme();
  return (
    <View {...(still ? {} : mark("tabs"))} style={{ flexDirection: "row", flexWrap: "nowrap", padding: 4, gap: 4, borderRadius: 22, backgroundColor: name === "light" ? stage.silver : stage.chip, borderWidth: 1, borderColor: colors.borderSubtle }}>
      {tabs.map((t) => {
        const on = t.key === value;
        return <Pressable key={t.key} {...here(on)} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={3} onPress={() => onChange(t.key)} style={({ pressed }) => ({ flexGrow: 1, flexShrink: 1, flexBasis: "auto", minWidth: 0, minHeight: 40, justifyContent: "center", alignItems: "center", borderRadius: 22, paddingHorizontal: 8, opacity: pressed ? 0.8 : 1, backgroundColor: on ? stage.onNight : "transparent", ...(on ? { shadowColor: stage.night, shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } } : {}) })}>
          <Text numberOfLines={1} style={{ color: on ? stage.night : colors.textSecondary, fontSize: 14, fontWeight: on ? "600" : "500" }}>{t.label}</Text>
        </Pressable>;
      })}
    </View>
  );
}
