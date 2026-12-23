import { L } from "../lib/i18n";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useState, type ReactNode } from "react";
import { Icon, useExperienceTheme } from "@autodeck/ui/native";
import type { Service } from "@autodeck/core";
import { ServiceIdentityMedia } from "./ServiceIdentityMedia";
import type { ServiceReviews } from "../lib/review-service";

/** Section title in the service page's own voice: short, bold, left aligned. */
export function SectionTitle({ title, extra }: { title: string; extra?: ReactNode }) {
  const { colors } = useExperienceTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
      <Text accessibilityRole="header" style={{ color: colors.textPrimary, fontSize: 20, lineHeight: 26, fontWeight: "700", letterSpacing: -0.5, flex: 1 }}>{title}</Text>
      {extra}
    </View>
  );
}

/** Dark hero: the service's photo, the area as a kicker, the name, one line. */
export function ServiceHero({ service, kicker, title, line, note }: { service: Service; kicker: string; title: string; line?: string | undefined; note?: string | undefined }) {
  return (
    <View testID="service-hero" style={{ borderRadius: 28, overflow: "hidden", backgroundColor: "black" }}>
      <ServiceIdentityMedia service={service} hero />
      <View style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 22, gap: 6 }}>
        {kicker ? <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 11, lineHeight: 14, fontWeight: "600", letterSpacing: 2 }}>{kicker.toUpperCase()}</Text> : null}
        <Text accessibilityRole="header" style={{ color: "white", fontSize: 30, lineHeight: 34, fontWeight: "800", letterSpacing: -1 }}>{title}</Text>
        {line ? <Text numberOfLines={2} style={{ color: "rgba(255,255,255,0.82)", fontSize: 14, lineHeight: 20 }}>{line}</Text> : null}
        {note ? <Text style={{ color: "rgba(255,255,255,0.6)", fontSize: 12, lineHeight: 17 }}>{note}</Text> : null}
      </View>
    </View>
  );
}

/** Up to three facts from the service record, in one card. */
export function ServiceFacts({ facts }: { facts: { value: string; label: string }[] }) {
  const { colors } = useExperienceTheme();
  if (!facts.length) return null;
  return (
    <View testID="service-facts" style={{ flexDirection: "row", borderRadius: 22, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surface, paddingVertical: 16 }}>
      {facts.slice(0, 3).map((f, i) => (
        <View key={f.label} style={{ flex: 1, minWidth: 0, alignItems: "center", paddingHorizontal: 8, gap: 4, borderLeftWidth: i ? 1 : 0, borderLeftColor: colors.borderSubtle }}>
          <Text numberOfLines={2} style={{ color: colors.textPrimary, fontSize: 15, lineHeight: 20, fontWeight: "700", textAlign: "center", letterSpacing: -0.3 }}>{f.value}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 11, lineHeight: 14, textAlign: "center" }}>{f.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Choices in the same family. Choosing opens that option's page; nothing is booked. */
export function ServiceOptions({ current, options, label, price, onOpen }: { current: string; options: Service[]; label: (s: Service) => string; price: (s: Service) => string; onOpen: (s: Service) => void }) {
  const { colors } = useExperienceTheme();
  if (options.length < 2) return null;
  return (
    <View testID="service-options" style={{ gap: 12 }}>
      <SectionTitle title="Choose an option" extra={<Text style={{ color: colors.textSecondary, fontSize: 12 }}>{options.length} options</Text>} />
      <View accessibilityRole="radiogroup" accessibilityLabel="Service options" style={{ gap: 8 }}>
        {options.map((o) => {
          const on = o.id === current;
          return (
            <Pressable key={o.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${label(o)}, ${price(o)}`} onPress={() => { if (!on) onOpen(o); }}
              style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, borderWidth: on ? 2 : 1, borderColor: on ? colors.textPrimary : colors.borderSubtle, backgroundColor: colors.surface }}>
              <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 1.5, borderColor: on ? colors.textPrimary : colors.borderStrong }} />
              <Text numberOfLines={2} style={{ flex: 1, minWidth: 0, color: colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: on ? "700" : "500" }}>{label(o)}</Text>
              <Text style={{ color: colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: "700", flexShrink: 0, maxWidth: "40%", textAlign: "right" }}>{price(o)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: colors.textSecondary, fontSize: 11, lineHeight: 16 }}>Choosing an option shows its page. Nothing is booked yet.</Text>
    </View>
  );
}

/** Ratings and recent comments, a short horizontal rail of cards. */
export function ServiceReviewsRail({ reviews }: { reviews: ServiceReviews }) {
  const { colors } = useExperienceTheme();
  const recent = reviews.recent.filter((r) => r.comment?.trim());
  return (
    <View testID="service-reviews" style={{ gap: 12 }}>
      <SectionTitle title="Owners say" extra={<View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Icon name="star" size={13} color={colors.accent} filled /><Text style={{ color: colors.textSecondary, fontSize: 12 }}>{`${reviews.average?.toFixed(1)} from ${reviews.count} rating${reviews.count === 1 ? "" : "s"}`}</Text></View>} />
      {recent.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {recent.map((r, i) => (
            <View key={`${r.date}-${i}`} style={{ width: 260, borderRadius: 22, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surface, padding: 16, gap: 10 }}>
              <View accessibilityLabel={`${r.rating} of 5`} style={{ flexDirection: "row", gap: 2 }}>{[1, 2, 3, 4, 5].map((n) => <Icon key={n} name="star" size={14} color={n <= r.rating ? colors.accent : colors.borderStrong} filled={n <= r.rating} />)}</View>
              <Text numberOfLines={4} style={{ color: colors.textPrimary, fontSize: 14, lineHeight: 20 }}>{r.comment}</Text>
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

/** How to look after the work once the car is home. */
export function ServiceAfterCare({ tips }: { tips: readonly string[] }) {
  const { colors } = useExperienceTheme();
  if (!tips.length) return null;
  return (
    <View testID="service-after-care" style={{ gap: 12 }}>
      <SectionTitle title="After care" />
      <View style={{ borderRadius: 22, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surface, paddingHorizontal: 16 }}>
        {tips.map((tip, i) => <Text key={tip} style={{ color: colors.textPrimary, fontSize: 14, lineHeight: 21, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.borderSubtle }}>{tip}</Text>)}
      </View>
    </View>
  );
}

/** Common questions, closed until tapped. One open at a time. */
export function ServiceQuestions({ items }: { items: readonly { ask: string; answer: string }[] }) {
  const { colors } = useExperienceTheme();
  const [open, setOpen] = useState<string | null>(null);
  if (!items.length) return null;
  return (
    <View testID="service-questions" style={{ gap: 12 }}>
      <SectionTitle title="Questions" />
      <View style={{ borderRadius: 22, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surface, paddingHorizontal: 16 }}>
        {items.map((q, i) => (
          <View key={q.ask} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: colors.borderSubtle }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === q.ask }} onPress={() => setOpen(open === q.ask ? null : q.ask)} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
              <Text style={{ flex: 1, minWidth: 0, color: colors.textPrimary, fontSize: 14, lineHeight: 20, fontWeight: "600" }}>{q.ask}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12, lineHeight: 16, fontWeight: "600" }}>{open === q.ask ? "Hide" : "Show"}</Text>
            </Pressable>
            {open === q.ask ? <Text style={{ color: colors.textSecondary, fontSize: 14, lineHeight: 21, paddingBottom: 16 }}>{q.answer}</Text> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Other families in the same area, each at its lowest listed price. */
export function ServiceNeighbours({ area, items, label, price, onOpen }: { area: string; items: Service[]; label: (s: Service) => string; price: (s: Service) => string; onOpen: (s: Service) => void }) {
  const { colors } = useExperienceTheme();
  if (!items.length) return null;
  return (
    <View testID="service-neighbours" style={{ gap: 12 }}>
      <SectionTitle title={`More in ${area}`} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {items.map((s) => (
          <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={`Open ${label(s)}, ${price(s)}`} onPress={() => onOpen(s)}
            style={{ width: 168, minHeight: 104, borderRadius: 22, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surface, padding: 16, justifyContent: "space-between", gap: 12 }}>
            <View style={{ gap: 4 }}>
              <Text numberOfLines={2} style={{ color: colors.textPrimary, fontSize: 13, lineHeight: 18, fontWeight: "600" }}>{label(s)}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12, lineHeight: 16 }}>{`From ${price(s)}`}</Text>
            </View>
            <Text style={{ color: colors.textPrimary, fontSize: 12, lineHeight: 16, fontWeight: "600" }}><L>View</L></Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
