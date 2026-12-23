// One car on Today: what it is, where it is, where it stands, and one black button for the next step.
// Tapping the car itself opens its job page too.
import { useLang } from "../lib/language";
import { Pressable, Text, View } from "react-native";
import { colors, floor, isNightPalette, spacing, typography } from "@autodeck/ui";

export type NextStepCardProps = {
  car: string;
  detail?: string | undefined;
  place?: string | undefined;
  garage?: boolean;
  stage: string;
  stageNote?: string | undefined;
  late?: boolean;
  next: string;
  onPress: () => void;
};

export function NextStepCard({ car, detail, place, garage, stage, stageNote, late, next, onPress }: NextStepCardProps) {
  const { t } = useLang();
  return (
    <View testID="next-step-card" style={{ backgroundColor: isNightPalette ? colors.surface : floor.card, borderRadius: 22, padding: 18, gap: 14 }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${car}`} onPress={onPress} style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ ...typography.bodyMedium, fontSize: 17, fontWeight: "600", color: colors.textPrimary }}>{car}</Text>
          {detail ? <Text numberOfLines={1} style={{ ...typography.caption, fontSize: 13, color: colors.textMuted, marginTop: 2 }}>{detail}</Text> : null}
        </View>
        {place ? (
          <Text numberOfLines={1} style={{ flexShrink: 0, maxWidth: "45%", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, overflow: "hidden", fontSize: 12, fontWeight: "600", backgroundColor: garage ? floor.garageTagBg : floor.studioTagBg, color: garage ? floor.garageTagInk : floor.studioTagInk }}>{place}</Text>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: late ? colors.error : garage ? floor.garage : floor.studio }} />
        <Text numberOfLines={1} style={{ ...typography.caption, fontSize: 14, color: late ? colors.error : colors.textSecondary, flexShrink: 1 }}>{stageNote ? `${t(stage)} · ${stageNote}` : t(stage)}</Text>
      </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`${t(next)}, ${car}`} onPress={onPress}
        style={({ pressed }) => ({ minHeight: 52, borderRadius: 26, backgroundColor: floor.ink, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.md, opacity: pressed ? 0.85 : 1 })}>
        <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "600", color: floor.onInk }}>{t(next)}</Text>
      </Pressable>
    </View>
  );
}
