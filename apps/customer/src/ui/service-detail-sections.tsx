import { cardBox, listBox } from "../lib/metrics";
import { L } from "../lib/i18n";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { floor } from "@autodeck/ui/tokens";
import { useState, type ReactNode } from "react";
import { Icon, useExperienceTheme } from "@autodeck/ui/native";
import type { Service } from "@autodeck/core";
import { useReduceMotion } from "../lib/reduce-motion";
import { FilmCard, FilmKicker, SOFT_WHITE } from "./film";
import { ServiceIdentityMedia, serviceArt } from "./ServiceIdentityMedia";
import type { ServiceReviews } from "../lib/review-service";

/** Section title in the service page's own voice: short, bold, left aligned. */
export function SectionTitle({ title, extra }: { title: string; extra?: ReactNode }) {
  const { colors } = useExperienceTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
      <Text accessibilityRole="header" style={{ color: colors.textPrimary, fontSize: 17, lineHeight: 22, fontWeight: "700", letterSpacing: -0.4, flex: 1 }}>{title}</Text>
      {extra}
    </View>
  );
}

/** How the page opens: the service's photo with its name on it. A product shot or a brand logo keeps its own ground, with the name below. */
export function ServiceHero({ service, kicker, title, line, note }: { service: Service; kicker: string; title: string; line?: string | undefined; note?: string | undefined }) {
  const moving = !useReduceMotion(), art = serviceArt(service);
  const words = <View style={{ gap: 2 }}>
    {kicker ? <FilmKicker>{kicker}</FilmKicker> : null}
    <Text accessibilityRole="header" style={{ color: floor.onInk, fontSize: 20, lineHeight: 26, fontWeight: "800", letterSpacing: -0.6 }}>{title}</Text>
    {line ? <Text numberOfLines={2} style={{ color: SOFT_WHITE, fontSize: 14, lineHeight: 19 }}>{line}</Text> : null}
    {note ? <Text style={{ color: SOFT_WHITE, fontSize: 12, lineHeight: 17 }}>{note}</Text> : null}
  </View>;
  if (art) return <FilmCard testID="service-hero" image={art} height={132} moving={moving}>{words}</FilmCard>;
  return <View testID="service-hero" style={{ borderRadius: 16, overflow: "hidden", backgroundColor: floor.ink }}>
    <ServiceIdentityMedia service={service} hero />
    <View style={{ padding: 14 }}>{words}</View>
  </View>;
}

/** Short lines with a tick: what you get. Without the tick: what to know. */
export function ServicePoints({ title, items, ticks = false }: { title: string; items: readonly string[]; ticks?: boolean }) {
  const { colors } = useExperienceTheme();
  if (!items.length) return null;
  return <View style={{ gap: 8 }}>
    <SectionTitle title={title} />
    <View style={{ ...listBox(colors), paddingVertical: 12, gap: 8 }}>
      {items.map((x) => <View key={x} style={{ flexDirection: "row", gap: 12 }}>
        {ticks ? <Icon name="check" color={colors.accent} size={18} /> : null}
        <Text style={{ flex: 1, color: ticks ? colors.textPrimary : colors.textSecondary, fontSize: 14, lineHeight: 19 }}>{x}</Text>
      </View>)}
    </View>
  </View>;
}

/** Price and the one next step, always in reach at the bottom of the page. */
export function ServiceBar({ price, sub, note, children, floating }: { price: string | null; sub?: string | null; note?: string | null; children: ReactNode; floating: boolean }) {
  const { colors } = useExperienceTheme();
  const place = floating ? { position: "absolute" as const, left: 16, right: 16, bottom: (Platform.OS === "web" ? "calc(96px + env(safe-area-inset-bottom, 0px))" : 96) as number, borderRadius: 30, ...(Platform.OS === "web" ? ({ boxShadow: "0 12px 36px rgba(0,0,0,.18)" } as object) : {}) } : { borderTopWidth: 1, borderTopColor: colors.borderSubtle };
  return <View testID="service-bar" style={{ ...place, gap: 8, paddingVertical: floating ? 8 : 12, paddingLeft: 20, paddingRight: floating ? 8 : 20, backgroundColor: floating ? colors.surface : colors.canvas }}>
    {note ? <Text accessibilityRole="alert" style={{ fontSize: 13, lineHeight: 18, color: colors.textSecondary }}>{note}</Text> : null}
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: price ? "space-between" : "flex-end", gap: 12 }}>
    {price ? <View style={{ flexShrink: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={{ fontSize: 17, lineHeight: 22, fontWeight: "700", letterSpacing: -0.4, color: colors.textPrimary }}>{price}</Text>
      {sub ? <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: colors.textSecondary }}>{sub}</Text> : null}
    </View> : null}
    <View style={{ flexDirection: "row", gap: 8, flexGrow: price ? 0 : 1 }}>{children}</View>
    </View>
  </View>;
}

/** Up to three facts from the service record, in one card. */
export function ServiceFacts({ facts }: { facts: { value: string; label: string }[] }) {
  const { colors } = useExperienceTheme();
  if (!facts.length) return null;
  return (
    <View testID="service-facts" style={{ ...cardBox(colors), flexDirection: "row", paddingVertical: 10 }}>
      {facts.slice(0, 3).map((f, i) => (
        <View key={f.label} style={{ flex: 1, minWidth: 0, alignItems: "center", paddingHorizontal: 8, gap: 4, borderLeftWidth: i ? 1 : 0, borderLeftColor: colors.borderSubtle }}>
          <Text numberOfLines={2} style={{ color: colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: "700", textAlign: "center", letterSpacing: -0.3 }}>{f.value}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 11, lineHeight: 14, textAlign: "center" }}>{f.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Every choice in the same family, this one marked. Choosing opens that option; nothing is booked. */
export function ServiceOptions({ current, options, label, price, onOpen }: { current: string; options: Service[]; label: (s: Service) => string; price: (s: Service) => string; onOpen: (s: Service) => void }) {
  const { colors } = useExperienceTheme();
  if (options.length < 2) return null;
  return (
    <View testID="service-options" style={{ gap: 8 }}>
      <SectionTitle title="Other options" />
      <View accessibilityRole="radiogroup" accessibilityLabel="Service options" style={listBox(colors)}>
        {options.map((o, i) => {
          const on = o.id === current;
          return (
            <Pressable key={o.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${label(o)}, ${price(o)}`} onPress={() => { if (!on) onOpen(o); }}
              style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.borderSubtle }}>
              <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 1.5, borderColor: on ? colors.textPrimary : colors.borderStrong }} />
              <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, color: colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: on ? "700" : "500" }}>{label(o)}</Text>
              <Text style={{ color: colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: "700", flexShrink: 0, maxWidth: "40%", textAlign: "right" }}>{price(o)}</Text>
            </Pressable>
          );
        })}
      </View>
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

/** How to look after the work once the car is home. */
export function ServiceAfterCare({ tips }: { tips: readonly string[] }) {
  const { colors } = useExperienceTheme();
  if (!tips.length) return null;
  return (
    <View testID="service-after-care" style={{ gap: 8 }}>
      <SectionTitle title="After care" />
      <View style={listBox(colors)}>
        {tips.map((tip, i) => <Text key={tip} style={{ color: colors.textPrimary, fontSize: 14, lineHeight: 19, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.borderSubtle }}>{tip}</Text>)}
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
    <View testID="service-questions" style={{ gap: 8 }}>
      <SectionTitle title="Questions" />
      <View style={listBox(colors)}>
        {items.map((q, i) => (
          <View key={q.ask} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: colors.borderSubtle }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === q.ask }} onPress={() => setOpen(open === q.ask ? null : q.ask)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
              <Text style={{ flex: 1, minWidth: 0, color: colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: "600" }}>{q.ask}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12, lineHeight: 16, fontWeight: "600" }}>{open === q.ask ? "Hide" : "Show"}</Text>
            </Pressable>
            {open === q.ask ? <Text style={{ color: colors.textSecondary, fontSize: 14, lineHeight: 19, paddingBottom: 16 }}>{q.answer}</Text> : null}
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
    <View testID="service-neighbours" style={{ gap: 8 }}>
      <SectionTitle title={`More in ${area}`} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {items.map((s) => (
          <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={`Open ${label(s)}, ${price(s)}`} onPress={() => onOpen(s)}
            style={{ width: 150, minHeight: 84, ...cardBox(colors), padding: 12, justifyContent: "space-between", gap: 12 }}>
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
