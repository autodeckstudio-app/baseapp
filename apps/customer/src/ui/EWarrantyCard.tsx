import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { space } from "@autodeck/ui/theme";
import { Button, Chip, Pane, T } from "./kit";
import type { EWarrantyCard as Card } from "../lib/protection-plan";

/** One e-warranty card: kind, product, dates, a bar of cover used, and the brand card when we have it. */
export function EWarrantyCard({ card, onOpen }: { card: Card; onOpen?: (warrantyId: string) => Promise<void> }) {
  const { colors } = useExperienceTheme();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const fill = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (card.progress === null) return;
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (!alive) return;
      if (reduce) fill.setValue(card.progress ?? 0);
      else Animated.timing(fill, { toValue: card.progress ?? 0, duration: 280, useNativeDriver: false }).start();
    });
    return () => { alive = false; };
  }, [card.progress, fill]);
  const tone = !card.active ? "neutral" : card.status.endsWith("days left") ? "accent" : "premium";
  return (
    <Pane pad="inset" testID={`e-warranty-${card.key}`}>
      <View accessible accessibilityLabel={`${card.title}. ${card.dates}. ${card.status}.`} style={{ gap: space.line }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.breath }}>
          <T role="label" tone="tertiary">{`${card.kind} e-warranty`}</T>
          <Chip label={card.status} tone={tone} small />
        </View>
        <View style={{ gap: 2 }}>
          <T role="heading">{card.title}</T>
          <T role="caption" tone="secondary">{`${card.product} · ${card.dates}`}</T>
        </View>
        {card.progress !== null ? (
          <View style={{ height: 4, borderRadius: 4, backgroundColor: colors.borderSubtle, overflow: "hidden" }}>
            <Animated.View style={{ height: 4, borderRadius: 4, backgroundColor: card.active ? colors.premium : colors.textTertiary, width: fill.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }} />
          </View>
        ) : null}
        {card.certificateFor && onOpen ? (
          <>
            <Button label="Open brand e-warranty" kind="quiet" busy={busy} onPress={() => { setBusy(true); setFailed(false); onOpen(card.certificateFor!).catch(() => setFailed(true)).finally(() => setBusy(false)); }} />
            {failed ? <T role="caption" tone="danger">Couldn't open the card. Check your connection and try again.</T> : null}
          </>
        ) : (
          <T role="caption" tone="tertiary">{card.source === "customer" ? "Add the brand card under Documents to keep it here." : "The brand e-warranty card shows here once it's registered."}</T>
        )}
      </View>
    </Pane>
  );
}
