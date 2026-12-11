// The "In the studio" card on Bookings: stage, one plain line, progress and one action.
import { View } from "react-native";
import { metrics } from "../lib/metrics";
import { glassInner } from "../lib/glass";
import { Button, Kicker, Pane, T } from "./kit";
import { STAGES } from "./job-stage";

export function LiveStageCard({ stage, readyText, actionLabel, onAction }: { stage: { index: number; headline: string; line: string }; readyText: string | null; actionLabel: string; onAction: () => void }) {
  return (
    <Pane pad="inset">
      <View style={{ gap: metrics.innerGap }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <Kicker tone="accent">In the studio</Kicker>
          <T role="caption" tone="secondary">Step {Math.max(stage.index + 1, 1)} of {STAGES.length}</T>
        </View>
        <T role="heading">{stage.headline}</T>
        <T role="body" tone="secondary">{stage.line}</T>
        <View accessibilityRole="progressbar" accessibilityLabel={`Step ${Math.max(stage.index + 1, 0)} of ${STAGES.length}`} style={{ flexDirection: "row", gap: 6 }}>
          {STAGES.map((st, i) => <View key={st} style={{ flex: 1, height: 6, borderRadius: 4, backgroundColor: i <= stage.index ? "#EC8638" : glassInner.backgroundColor }} />)}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <T role="bodyStrong" style={{ flex: 1 }}>{readyText ? `Ready ${readyText}` : ""}</T>
          <Button label={actionLabel} onPress={onAction} style={{ marginTop: 0 }} />
        </View>
      </View>
    </Pane>
  );
}
