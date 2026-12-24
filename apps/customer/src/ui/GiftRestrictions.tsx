// What to know before paying for a gift, in one line. The full sentence stays in core (GIFT_TERMS.nonRefundable)
// for the redeem step and the share message.
import { T } from "./kit";

export function GiftRestrictions({ days }: { days?: number | undefined }) {
  return <T role="caption" tone="secondary">{`${days ? `Valid ${days} days, no extensions. ` : ""}No refund, no cash, cannot be passed on.`}</T>;
}
