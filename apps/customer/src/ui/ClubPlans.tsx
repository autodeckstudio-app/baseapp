// The Club plans as metal plates to slide through, and what the chosen one holds. Every number comes from the plan's own record.
import { Platform, Pressable, ScrollView, Text, View, type ViewStyle } from "react-native";
import { stage, stageArt, stageHeading } from "@autodeck/ui/tokens";
import { discountLine, pickupsLine, refreshesLine, type CompareCol } from "../lib/membership-view";
import { rupees } from "./kit";
import { Panel, PanelRow } from "./floor";

const METAL = [stageArt.planSilver, stageArt.planGold, stageArt.planNight];
const web = Platform.OS === "web";

export function ClubPlans({ cols, picked, onPick, gutter = 20 }: { cols: CompareCol[]; picked: string | null; onPick: (planId: string) => void; gutter?: number }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: 2, gap: 10 }}>
    {cols.map((c, i) => {
      const on = c.id === picked;
      return <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${c.name}, ${rupees(c.price)} a month`} onPress={() => onPick(c.id)} style={({ pressed }) => ({ width: 200, height: 118, borderRadius: 16, padding: 14, justifyContent: "space-between", borderWidth: 2, borderColor: on ? stage.ember : "transparent", ...(web ? ({ backgroundImage: METAL[Math.min(i, 2)], backgroundOrigin: "border-box" } as ViewStyle) : { backgroundColor: stage.night }), opacity: pressed ? 0.85 : 1 })}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Text numberOfLines={1} style={{ ...stageHeading, flexShrink: 1, fontSize: 16, lineHeight: 21, color: stage.onNight } as never}>{c.name}</Text>
          {c.current || c.best ? <Text style={{ fontSize: 12, lineHeight: 16, color: stage.onNight }}>{c.current ? "Your plan" : "Best rate"}</Text> : null}
        </View>
        <View style={{ gap: 1 }}>
          <Text style={{ fontSize: 13, lineHeight: 18, color: stage.onNight }}>{`${c.washes} washes`}</Text>
          <Text style={{ fontSize: 14, lineHeight: 19, fontWeight: "600", color: stage.onNight }}>{`${rupees(c.price)} a month`}</Text>
        </View>
      </Pressable>;
    })}
  </ScrollView>;
}

/** Only what this plan really holds: a line with nothing behind it is left out. */
export function PlanHolds({ plan }: { plan: CompareCol }) {
  return <Panel testID="plan-holds">
    <PanelRow object="wash" title={`${plan.washes} washes`} />
    {pickupsLine(plan.pickups) ? <PanelRow object="garage" title={pickupsLine(plan.pickups)!} /> : null}
    {refreshesLine(plan.refreshes) ? <PanelRow object="surface" title={refreshesLine(plan.refreshes)!} /> : null}
    {plan.priority ? <PanelRow object="bookings" title="First pick of times" /> : null}
    {discountLine(plan.discount) ? <PanelRow object="gift" title={discountLine(plan.discount)!} /> : null}
  </Panel>;
}

/** "A month, about \u20b9750 a wash". The first plan never makes a value claim. */
export function monthLine(c: CompareCol): string {
  if (/^starter$/i.test(c.name) || c.perWash === null || !(c.perWash > 0)) return "A month";
  return `A month, ${c.perWash % 100 ? "about " : ""}${rupees(Math.round(c.perWash / 100) * 100)} a wash`;
}
