// One visit in a list of visits: what was done and when on the left; its bill, or the visit itself, on the right.
// Shared by the car's page and the list of every visit.
import { Pressable, Text, View } from "react-native";
import { jobStatusLabel } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import type { FloatingObjectName } from "./FloatingObject";
import { PanelRow } from "./floor";

const day = (iso: string) => { const t = Date.parse(iso); return Number.isNaN(t) ? null : new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }); };
const pictureOf = (title: string): FloatingObjectName => (/wash|foam/i.test(title) ? "wash" : /ceramic|coat/i.test(title) ? "ceramic" : /ppf|film|wrap/i.test(title) ? "layers" : /detail|interior|clean/i.test(title) ? "surface" : "tools");

export function HistoryVisitRow({ at, title, caption, status, onPress, bill, testID }: { at: string; title: string; caption?: string | null; status: string; onPress?: (() => void) | undefined; bill?: { label: string; onPress: () => void; testID?: string } | null; testID?: string }) {
  // Handed over is what a past visit is; only another state is worth a word.
  const state = status === "DELIVERED" ? null : jobStatusLabel(status) ?? null;
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
    <View style={{ flex: 1, minWidth: 0 }}><PanelRow object={pictureOf(title)} title={title} sub={[day(at), state, caption].filter(Boolean).join(", ")} word={onPress && !bill ? "Open" : null} onPress={onPress} {...(testID ? { testID } : {})} /></View>
    {bill ? <Pressable testID={bill.testID} accessibilityRole="button" accessibilityLabel={bill.label} onPress={bill.onPress} style={({ pressed }) => ({ minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}><Text style={{ fontSize: 13, fontWeight: "500", color: stage.word }}>Bill</Text></Pressable> : null}
  </View>;
}
