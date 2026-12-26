import { View } from "react-native";
import { orderPayment, type BookingRuleSet, type VehicleCategory } from "@autodeck/core";
import { useOrder } from "../hooks/useOrder";
import type { CustomerQuote } from "../lib/service-quote";
import { Facts } from "./choices";
import { Button, Notice, T, rupees } from "./kit";

/** What the half is for, said before it is paid. */
export function HalfNowTerms({ rules }: { rules: BookingRuleSet }) {
  return <T role="caption" tone="secondary">{`The ${rules.orderPercent}% pays for the product ordered for your car. Once we order it, it is not refunded if you cancel. Before that, you get all of it back.`}</T>;
}

/** Said yes to a price for work we must order: half now, and the time later. */
export function HalfNow({ quote, vehicleCategory }: { quote: CustomerQuote; vehicleCategory: VehicleCategory }) {
  const order = useOrder(() => undefined), offer = quote.offer, serviceId = quote.scope.serviceId;
  if (!offer || !serviceId) return null;
  const pay = orderPayment(offer.totalPaise, order.rules);
  return <View style={{ gap: 14 }}>
    <Facts title="We order this for your car" rows={[{ label: "Pay now", value: rupees(pay.payNowPaise), strong: true }, { label: "Before you take the car", value: rupees(pay.balancePaise) }, { label: "Your time", value: "You pick it once it is here" }]} />
    <HalfNowTerms rules={order.rules} />
    <Button label={`Pay ${order.rules.orderPercent}% now`} busy={order.busy} disabled={!order.ready || order.busy} onPress={() => void order.place({ serviceId, vehicleId: quote.scope.vehicleId, vehicleCategory, totalPaise: offer.totalPaise, studioId: quote.studioId, quote: { id: quote.id, revision: offer.revision, termsVersion: offer.termsVersion } })} />
    {order.problem ? <Notice title="Not ordered yet" body={order.problem} /> : null}
  </View>;
}
