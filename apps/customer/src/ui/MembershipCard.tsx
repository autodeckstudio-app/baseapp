// The one membership card. Used only by the membership hub; Home links here and never repeats it.
import { View } from "react-native";
import type { Membership } from "@autodeck/core";
import { space } from "@autodeck/ui/theme";
import { glassInner } from "../lib/glass";
import { metrics } from "../lib/metrics";
import { cardState, daysLabel, discountLine, pickupsLeftLine, refreshesLeftLine } from "../lib/membership-view";
import { carryOverLine } from "../lib/membership-rules";
import { Chip, Pane, T } from "./kit";

export function MembershipCard({ membership, today }: { membership: Membership; today: string }) {
  const s = cardState(membership, today);
  const pending = membership.status === "pending";
  const tier = `${membership.tier.charAt(0).toUpperCase()}${membership.tier.slice(1)}`;
  const label = pending ? null : daysLabel(s);
  const rule = carryOverLine();
  return (
    <Pane pad="none" round="hero" fill="cool" tone="premium">
      <View style={{ padding: 24, gap: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T role="label" tone="secondary">{tier} membership</T>
          {pending ? <Chip label="Payment pending" /> : label ? <Chip label={label} tone={s.endingSoon || s.ended ? "accent" : "neutral"} /> : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 22 }}>
          <T role="display" style={{fontSize:64,lineHeight:70}}>{pending ? s.total : s.left}</T>
          <T tone="secondary">{pending ? "washes after activation" : `of ${s.total} washes left`}</T>
        </View>
        {!pending?<View accessibilityRole="progressbar" accessibilityLabel={`${s.left} of ${s.total} washes left`} style={{ flexDirection: "row", gap: 5 }}>
          {Array.from({ length: Math.min(s.total, 24) }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 5, borderRadius: 9999, backgroundColor: !pending && i < s.left ? "#8DACC8" : glassInner.backgroundColor }} />
          ))}
        </View>:null}
        {pending ? (
          <T tone="secondary">{`${discountLine(membership.discountPercent) ? `${discountLine(membership.discountPercent)}. ` : ""}Benefits unlock once payment is confirmed.`}</T>
        ) : (
          // Usage left, expiry right: one line instead of three.
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
            <T tone="secondary" style={{ flex: 1 }}>{[`${s.used} used`, pickupsLeftLine(membership), refreshesLeftLine(membership), membership.prioritySlot ? "Priority slot" : null, discountLine(membership.discountPercent)].filter(Boolean).join(" · ")}</T>
            {membership.endDate ? <T role="bodyStrong">Until {new Date(membership.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</T> : null}
          </View>
        )}
        {!pending && s.noWashes && !s.ended ? <T tone="secondary">All washes used for this cycle.</T> : null}
        {!pending && s.endingSoon && !s.ended ? <T tone="secondary">Your plan is ending. You can join the next plan once it ends.</T> : null}
        {rule ? <T role="caption" tone="tertiary">{rule}</T> : null}
      </View>
    </Pane>
  );
}
