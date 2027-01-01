// The Club plans as metal plates to slide through, and what the chosen one holds. Every number comes from the plan's own record.
import { Platform, Pressable, ScrollView, Text, View, type ViewStyle } from "react-native";
import { stage, stageArt, stageHeading } from "@autodeck/ui/tokens";
import { discountLine, pickupsLine, refreshesLine, type CompareCol } from "../lib/membership-view";
import { rupees } from "./kit";
import { MEMBERSHIP_DURATION_DAYS } from "@autodeck/core";
import { Panel, PanelRow } from "./floor";

const METAL = [stageArt.planSilver, stageArt.planGold, stageArt.planNight];
const web = Platform.OS === "web";

export function ClubPlans({ cols, picked, onPick, gutter = 16 }: { cols: CompareCol[]; picked: string | null; onPick: (planId: string) => void; gutter?: number }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: 4, gap: 8 }}>
    {cols.map((c, i) => {
      const on = c.id === picked;
      return <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${c.name}, ${rupees(c.price)} for ${MEMBERSHIP_DURATION_DAYS} days`} onPress={() => onPick(c.id)} style={({ pressed }) => ({ width: 200, height: 118, borderRadius: 16, padding: 16, justifyContent: "space-between", borderWidth: 2, borderColor: on ? stage.ember : "transparent", ...(web ? ({ backgroundImage: METAL[Math.min(i, 2)], backgroundOrigin: "border-box" } as ViewStyle) : { backgroundColor: stage.night }), opacity: pressed ? 0.85 : 1 })}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Text numberOfLines={1} style={{ ...stageHeading, flexShrink: 1, fontSize: 16, lineHeight: 20, color: stage.onPicture } as never}>{c.name}</Text>
          {c.current || c.best ? <Text style={{ fontSize: 12, lineHeight: 16, color: stage.onPicture }}>{c.current ? "Your plan" : "Best rate"}</Text> : null}
        </View>
        <View style={{ gap: 0 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, color: stage.onPicture }}>{`${c.washes} washes`}</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: stage.onPicture }}>{`${rupees(c.price)} for ${MEMBERSHIP_DURATION_DAYS} days`}</Text>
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

/** The term and per-wash comparison. The first plan never makes a value claim. */
export function monthLine(c: CompareCol): string {
  if (/^starter$/i.test(c.name) || c.perWash === null || !(c.perWash > 0)) return `${MEMBERSHIP_DURATION_DAYS} days`;
  return `${MEMBERSHIP_DURATION_DAYS} days, ${c.perWash % 100 ? "about " : ""}${rupees(Math.round(c.perWash / 100) * 100)} a wash`;
}
