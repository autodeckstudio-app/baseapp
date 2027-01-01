import { Text, View } from "react-native";
import type { Booking } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import { orderWords } from "../lib/order-words";
import { Section, panelBox } from "./floor";
import { NavIcon } from "./NavIcon";

const STEPS = ["Half paid", "Ordered", "At the studio", "Pick your time"] as const;
/** Where an order is. The one we are at is orange; what is done has a tick. */
export function OrderSteps({ booking }: { booking: Booking }) {
  const now = orderWords(booking), items = booking.order?.items ?? [];
  if (!now || booking.status === "PENDING") return null;
  return <Section name="Your order" testID="order-steps">
    <View style={{ ...panelBox, padding: 16, paddingBottom: 4 }}>{STEPS.map((title, i) => {
      const done = i < now.at, here = i === now.at;
      return <View key={title} accessible accessibilityLabel={`${title}, ${done ? "done" : here ? "now" : "later"}`} style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ width: 18, alignItems: "center" }}>
          <View style={{ width: 16, height: 16, marginTop: 0, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: done ? stage.ink : stage.panel, borderWidth: done ? 0 : 3, borderColor: here ? stage.ember : stage.line }}>{done ? <NavIcon name="check" size={16} color={stage.night} cut={stage.ink} /> : null}</View>
          {i < STEPS.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: done ? stage.ink : stage.line }} /> : null}
        </View>
        <Text style={{ flex: 1, paddingBottom: 8, fontSize: 14, lineHeight: 20, fontWeight: here ? "600" : "500", color: here || done ? stage.ink : stage.soft }}>{title}</Text>
      </View>;
    })}
      {items.length > 1 ? items.map((i) => <Text key={i.serviceId} style={{ paddingBottom: 8, fontSize: 12, lineHeight: 16, color: stage.soft }}>{`${i.name}: ${{ to_order: "being ordered", ordered: "on the way", here: "at the studio", unavailable: "not available right now" }[i.state]}`}</Text>) : null}
    </View>
  </Section>;
}
