import { MEMBERSHIP_DURATION_DAYS } from "@autodeck/core";
import { Facts } from "./choices";
import { Panel, PanelRow, Section } from "./floor";

/** Reviewable membership facts. These only present the existing plan rules. */
export function MembershipUpgradeTerms({ tier, paysFullPrice, late }: { tier: string; paysFullPrice: boolean; late: string }) {
  return <Section name="Before you upgrade" testID="upgrade-terms">
    <Facts rows={[
      { label: "Current plan", value: `Your ${tier} plan ends when you pay` },
      { label: "Unused washes and pickups", value: "Do not carry over" },
      { label: "Upgrade price", value: paysFullPrice ? "Full price, as part of this plan is used" : "Only the difference, as nothing is used yet" },
      { label: "New plan", value: "Starts once paid, for 30 days. Ends at midnight after the last day" },
      { label: "If you cancel late", value: late },
    ]} />
  </Section>;
}

export function MembershipActivationTerms({ rollover, discounted = false, late }: { rollover?: string | null; discounted?: boolean; late: string }) {
  return <Section name="Before you pay" testID="when-benefits-start">
    <Panel>
      <PanelRow object="club" title={`${MEMBERSHIP_DURATION_DAYS} days from payment confirmation`} sub="Pay once online or at the front desk. Renew when you want another term." />
      {rollover ? <PanelRow object="wash" title={rollover} /> : null}
      <PanelRow object="bookings" title="If you cancel late" sub={late} />
      {discounted ? <PanelRow object="gift" title="Your discount is taken off when you book" sub="On everything except washes" /> : null}
    </Panel>
  </Section>;
}
