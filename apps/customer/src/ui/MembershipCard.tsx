// What is left on the member's plan. Used only by the Club page; Home and You link there and never repeat it.
import type { Membership } from "@autodeck/core";
import { cardState, discountLine, pickupsLeftLine, refreshesLeftLine } from "../lib/membership-view";
import { carryOverLine } from "../lib/membership-rules";
import { Panel, PanelRow, Section, Tube } from "./floor";
import { T } from "./kit";

export function MembershipCard({ membership, today }: { membership: Membership; today: string }) {
  const s = cardState(membership, today);
  if (membership.status === "pending") return <Panel testID="plan-left">
    <PanelRow object="wash" title={`${s.total} washes`} sub="Yours once the payment is confirmed" />
    {discountLine(membership.discountPercent) ? <PanelRow object="gift" title={discountLine(membership.discountPercent)!} /> : null}
  </Panel>;
  const rule = carryOverLine();
  const pickups = pickupsLeftLine(membership), refreshes = refreshesLeftLine(membership), discount = discountLine(membership.discountPercent);
  return <Section name="Left on your plan" gap={8}>
    <Panel testID="plan-left">
      <PanelRow object="wash" title={s.noWashes && !s.ended ? "All washes used this month" : `${s.left} of ${s.total} washes left`}>
        <Tube value={s.total ? s.left / s.total : 0} label={`${s.left} of ${s.total} washes left`} />
      </PanelRow>
      {pickups ? <PanelRow object="garage" title={pickups} /> : null}
      {refreshes ? <PanelRow object="surface" title={refreshes} /> : null}
      {membership.prioritySlot ? <PanelRow object="bookings" title="First pick of times" /> : null}
      {discount ? <PanelRow object="gift" title={discount} /> : null}
    </Panel>
    {rule ? <T role="caption" tone="secondary">{s.endingSoon && !s.ended ? `${rule} You can join again once this plan ends.` : rule}</T> : null}
  </Section>;
}
