import { Facts } from "./choices";
import { Panel, PanelRow, Section } from "./floor";

/** Reviewable membership facts. These only present the existing plan rules. */
export function MembershipUpgradeTerms({ tier, paysFullPrice }: { tier: string; paysFullPrice: boolean }) {
  return <Section name="Before you upgrade" testID="upgrade-terms">
    <Facts rows={[
      { label: "Current plan", value: `Your ${tier} plan ends when you pay` },
      { label: "Unused washes and pickups", value: "Do not carry over" },
      { label: "Upgrade price", value: paysFullPrice ? "Full price, as part of this plan is used" : "Only the difference, as nothing is used yet" },
      { label: "New plan", value: "Starts once paid, for 30 days. Ends at midnight after the last day" },
    ]} />
  </Section>;
}

export function MembershipActivationTerms({ rollover, discounted = false }: { rollover?: string | null; discounted?: boolean } = {}) {
  return <Section name="Before you pay" testID="when-benefits-start">
    <Panel>
      <PanelRow object="club" title="Starts once your payment is confirmed" sub="Online is confirmed on its own. At the studio, pay the front desk." />
      {rollover ? <PanelRow object="wash" title={rollover} /> : null}
      {discounted ? <PanelRow object="gift" title="Your discount is taken off when you book" sub="On everything except washes" /> : null}
    </Panel>
  </Section>;
}
