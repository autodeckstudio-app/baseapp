// One tab switch for every studio screen (UI audit item 13): grey track, white selected pill, 44px taps.
// Same look as the job page's Work / Money / Office switch.
import { useLang } from "../lib/language";
import { Pressable, Text, View } from "react-native";
import { colors, radius, typography } from "@autodeck/ui";

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  const { t } = useLang();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: "row", alignSelf: "flex-start", padding: 4, gap: 4, borderRadius: radius.full, backgroundColor: "#F3F4F7" }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.id)}
            style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: on ? "#FFFFFF" : "transparent", ...(on ? ({ boxShadow: "0 2px 8px rgba(30,34,50,.10)" } as object) : {}) }}
          >
            <Text style={{ ...typography.captionMedium, fontSize: 14, color: on ? "#D95A0A" : colors.textPrimary }}>{t(o.label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
