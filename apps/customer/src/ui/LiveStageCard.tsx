// The "In the studio" card on Bookings: a photo that changes with the stage, one plain line, progress and one action.
import { Pressable, Text, View } from "react-native";
import { floor } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";
import { stageScene } from "../lib/page-scenes";
import { useReduceMotion } from "../lib/reduce-motion";
import { FilmCard, FilmKicker, FilmPill, SOFT_WHITE } from "./film";
import { STAGES } from "./job-stage";

export function LiveStageCard({ stage, readyText, actionLabel, onAction }: { stage: { index: number; headline: string; line: string }; readyText: string | null; actionLabel: string; onAction: () => void }) {
  const moving = !useReduceMotion();
  return (
    <FilmCard testID="live-stage" image={stageScene(stage.index)} height={196} moving={moving} enter>
      <View style={{ gap: 10 }}>
        <View style={{ gap: 2 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <FilmKicker>In the studio</FilmKicker>
            <Text style={{ fontSize: 12, color: SOFT_WHITE }}>Step {Math.max(stage.index + 1, 1)} of {STAGES.length}</Text>
          </View>
          <Text accessibilityRole="header" style={{ fontSize: 20, lineHeight: 27, fontWeight: "800", letterSpacing: -0.5, color: floor.onInk }}><L>{stage.headline}</L></Text>
          <Text style={{ fontSize: 14, lineHeight: 19, color: SOFT_WHITE }}><L>{stage.line}</L></Text>
        </View>
        <View accessibilityRole="progressbar" accessibilityLabel={`Step ${Math.max(stage.index + 1, 0)} of ${STAGES.length}`} style={{ flexDirection: "row", gap: 6 }}>
          {STAGES.map((st, i) => <View key={st} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= stage.index ? floor.studio : "rgba(255,255,255,.3)" }} />)}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <Text style={{ flex: 1, fontSize: 13, fontWeight: "600", color: floor.onInk }}>{readyText ? `Ready ${readyText}` : ""}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} onPress={onAction} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}><FilmPill solid label={actionLabel} /></Pressable>
        </View>
      </View>
    </FilmCard>
  );
}
