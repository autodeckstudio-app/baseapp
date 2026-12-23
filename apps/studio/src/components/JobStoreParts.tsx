import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { colors, formatPaise, spacing, typography } from "@autodeck/ui";
import { storeOrderHeadline } from "@autodeck/core";
import { listCounterOrders, type CounterOrder } from "../lib/store-counter";

/** Store parts to fit on this car. They are paid for before work starts; the Counter screen takes the money. */
export function JobStoreParts({ orderIds }: { orderIds: string[] }) {
  const ids = orderIds.join();
  const [orders, setOrders] = useState<CounterOrder[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!ids) return;
    let alive = true;
    listCounterOrders().then((r) => { if (alive) setOrders(r.orders.filter((o) => ids.split(",").includes(o.id))); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [ids]);
  if (!ids) return null;
  return (
    <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
      <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>Parts to fit</Text>
      {failed ? <Text style={{ ...typography.caption, color: colors.textMuted }}>The parts could not load. See them in Counter.</Text> : null}
      {orders.map((o) => (
        <View key={o.id} style={{ gap: 2 }}>
          <Text style={{ ...typography.body, color: colors.textPrimary }}>{o.lines.map((l) => `${l.quantity} × ${l.name}, ${l.variantLabel}`).join("\n")}</Text>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>{o.number} · {o.status === "completed" || o.status === "cancelled" ? storeOrderHeadline(o) : o.paid ? "paid" : `take ${formatPaise(o.totalPaise)} in Counter before fitting`}</Text>
        </View>
      ))}
    </View>
  );
}
