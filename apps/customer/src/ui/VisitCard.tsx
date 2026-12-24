import { useExperienceTheme } from "@autodeck/ui/native";
// One booking row in the reference style: photo tile, service, car, time, price, status.
import { cardBox } from "../lib/metrics";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { T } from "./kit";

export function VisitCard({ photo, title, car, when, price, chip, trailing, onPress }: { photo: ReactNode; title: string; car: string; when: string; price: string; chip?: ReactNode; trailing?: ReactNode; onPress: () => void }) {
  const { colors } = useExperienceTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: "center", ...cardBox(colors), padding: 8, paddingRight: 12, opacity: pressed ? 0.88 : 1 })}>
      <View style={{ width: 52, height: 52, borderRadius: 12, overflow: "hidden" }}>{photo}</View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <T role="bodyStrong" numberOfLines={1}>{title}</T>
        <T role="caption" tone="secondary" numberOfLines={1}>{[car, when].filter(Boolean).join(" · ")}</T>
        {price || chip ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <T role="bodyStrong" tone="accent">{price}</T>
            {chip}
          </View>
        ) : null}
      </View>
      {trailing}
    </Pressable>
  );
}
