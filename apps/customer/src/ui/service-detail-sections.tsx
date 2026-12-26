import { cardBox } from "../lib/metrics";
import { ScrollView, Text, View } from "react-native";
import { type ReactNode } from "react";
import { Icon, useExperienceTheme } from "@autodeck/ui/native";
import type { ServiceReviews } from "../lib/review-service";

/** Section title in the service page's own voice: short, bold, left aligned. */
export function SectionTitle({ title, extra }: { title: string; extra?: ReactNode }) {
  const { colors } = useExperienceTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
      <Text accessibilityRole="header" style={{ color: colors.textPrimary, fontSize: 15, lineHeight: 20, fontWeight: "700", letterSpacing: -0.4, flex: 1 }}>{title}</Text>
      {extra}
    </View>
  );
}

/** Ratings and recent comments, a short horizontal rail of cards. */
export function ServiceReviewsRail({ reviews }: { reviews: ServiceReviews }) {
  const { colors } = useExperienceTheme();
  const recent = reviews.recent.filter((r) => r.comment?.trim());
  return (
    <View testID="service-reviews" style={{ gap: 8 }}>
      <SectionTitle title="Owners say" extra={<View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Icon name="star" size={13} color={colors.accent} filled /><Text style={{ color: colors.textSecondary, fontSize: 12 }}>{`${reviews.average?.toFixed(1)} from ${reviews.count} rating${reviews.count === 1 ? "" : "s"}`}</Text></View>} />
      {recent.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {recent.map((r, i) => (
            <View key={`${r.date}-${i}`} style={{ ...cardBox(colors), width: 240, padding: 12, gap: 10 }}>
              <View accessibilityLabel={`${r.rating} of 5`} style={{ flexDirection: "row", gap: 2 }}>{[1, 2, 3, 4, 5].map((n) => <Icon key={n} name="star" size={14} color={n <= r.rating ? colors.accent : colors.borderStrong} filled={n <= r.rating} />)}</View>
              <Text numberOfLines={4} style={{ color: colors.textPrimary, fontSize: 14, lineHeight: 19 }}>{r.comment}</Text>
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

