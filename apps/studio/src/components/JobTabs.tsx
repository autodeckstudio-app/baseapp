// Job page sections (QA brief S6, 3 Dec 2026): Work, Money and Office as one small segmented control under the
// header tile, so the page is three short views instead of one long scroll. Display only.
import { useLang } from "../lib/language";
import { Pressable, Text, View } from "react-native";
import { colors, radius, spacing, typography } from "@autodeck/ui";

export type JobTab = "work" | "money" | "office";
const TABS: { id: JobTab; label: string }[] = [
  { id: "work", label: "Work" },
  { id: "money", label: "Money" },
  { id: "office", label: "Office" },
];

/** A dot marks a section that needs someone: money still to collect, or an office question waiting. */
export function JobTabs({ value, onChange, flags }: { value: JobTab; onChange: (t: JobTab) => void; flags: Partial<Record<JobTab, boolean>> }) {
  const { t: word } = useLang();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", padding: 4, gap: 4, borderRadius: radius.full, backgroundColor: "#F3F4F7", marginBottom: spacing.md }}>
      {TABS.map((t) => {
        const on = t.id === value;
        return (
          <Pressable
            key={t.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityHint={flags[t.id] ? "Needs attention" : undefined}
            onPress={() => onChange(t.id)}
            style={{ flex: 1, minHeight: 40, borderRadius: radius.full, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: on ? "#FFFFFF" : "transparent", ...(on ? ({ boxShadow: "0 2px 8px rgba(30,34,50,.10)" } as object) : {}) }}
          >
            <Text style={{ ...typography.captionMedium, fontSize: 14, color: on ? "#D95A0A" : colors.textPrimary }}>{word(t.label)}</Text>
            {flags[t.id] ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent }} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
