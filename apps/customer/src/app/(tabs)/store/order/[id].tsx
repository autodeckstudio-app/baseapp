// Order (phase 5 design): where it is, the code to collect it, the fitting day, the items and the total.
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useExperienceTheme } from "@autodeck/ui/native";
import { customerCanCancelStoreOrder, storeOrderHeadline, storeOrderSteps } from "@autodeck/core";
import { cancelStoreOrder, listMyStoreOrders, storeErrorText, type StoreOrderView } from "../../../../lib/store-service";
import { Button, Kicker, LinkAction, Loading, Notice, PageHeader, Pane, Row, Screen, T, rupees } from "../../../../ui/kit";

const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default function StoreOrderScreen() {
  const router = useRouter();
  const { colors } = useExperienceTheme();
  const { id, placed } = useLocalSearchParams<{ id: string; placed?: string }>();
  const [order, setOrder] = useState<StoreOrderView | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let alive = true;
    listMyStoreOrders().then((list) => { if (alive) setOrder(list.find((o) => o.id === id) ?? null); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [id]));

  if (failed && order === undefined) return <Screen appBar="Order"><Notice title="This order could not load" body="Check your connection and open it again." /></Screen>;
  if (order === undefined) return <Loading />;
  if (order === null) return <Screen appBar="Order"><Notice title="Order not found" action={<Button kind="quiet" label="My orders" onPress={() => router.navigate("/(tabs)/store/orders")} />} /></Screen>;

  const steps = storeOrderSteps(order.fulfilment);
  const at = steps.findIndex((s) => s.status === order.status);
  const cancelled = order.status === "cancelled";
  const showCode = order.fulfilment === "collect" && !cancelled && order.status !== "completed";
  const cancel = async () => {
    setBusy(true);
    setError(null);
    try { setOrder(await cancelStoreOrder(order.id)); setConfirmCancel(false); } catch (e) { setError(storeErrorText(e)); }
    setBusy(false);
  };

  return (
    <Screen appBar="Order" header={<PageHeader kicker={order.number} title={placed && order.status === "placed" ? "Order placed." : `${storeOrderHeadline(order)}.`} sub={order.fulfilment === "deliver" ? (order.address ?? null) : "At the studio"} />}>
      {!cancelled ? (
        <Pane pad="gap">
          {steps.map((s, i) => (
            <View key={s.status} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: i <= at ? colors.textPrimary : colors.borderSubtle, backgroundColor: i <= at ? colors.textPrimary : "transparent" }} />
              <T role={i === at ? "bodyStrong" : "body"} tone={i <= at ? "primary" : "secondary"}>{s.label}</T>
            </View>
          ))}
        </Pane>
      ) : null}
      {showCode ? (
        <Pane pad="gap">
          <T role="caption" tone="secondary">Show this at the counter</T>
          <T role="title" style={{ letterSpacing: 8 }}>{order.collectionCode}</T>
          <T role="caption" tone="secondary">Anyone you send can collect with this code.</T>
        </Pane>
      ) : null}
      {order.lines.some((l) => l.fittedAtStudio) && !cancelled ? (
        <Pane pad="gap">
          <Row title="Fitting" detail={order.fittingDay ? `${longDay(order.fittingDay)}, morning. The studio calls to confirm.` : "The studio calls you to fix a day."} last />
        </Pane>
      ) : null}
      <View style={{ gap: 8 }}>
        <Kicker>Items</Kicker>
        <Pane pad="gap">
          {order.lines.map((l) => (
            <Row key={`${l.productId}:${l.variantId}`} title={`${l.name}${l.variantLabel ? `, ${l.variantLabel}` : ""}${l.quantity > 1 ? ` × ${l.quantity}` : ""}${l.fittedAtStudio ? ", fitted" : ""}`} detail={rupees(l.linePaise)} detailTone="secondary" />
          ))}
          {order.deliveryPaise ? <Row title="Delivery" detail={rupees(order.deliveryPaise)} detailTone="secondary" /> : null}
          <Row title={order.paid ? "Paid" : "To pay"} detail={rupees(order.totalPaise)} last />
        </Pane>
        {!order.paid && !cancelled ? <T role="caption" tone="secondary">{order.fulfilment === "deliver" ? "Pay when it arrives: UPI or cash." : "Pay at the studio when you collect."}</T> : null}
      </View>
      {error ? <Notice title="Not cancelled" body={error} /> : null}
      {confirmCancel ? (
        <View style={{ gap: 4 }}>
          <T>Cancel this order? Nothing is charged.</T>
          <Button label="Yes, cancel the order" kind="danger" busy={busy} style={{ alignSelf: "stretch" }} onPress={() => void cancel()} />
          <Button kind="quiet" label="Keep the order" onPress={() => setConfirmCancel(false)} />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <LinkAction label="Help with this order" onPress={() => router.navigate("/(tabs)/messages")} />
          {customerCanCancelStoreOrder(order) ? <LinkAction label="Cancel order" onPress={() => setConfirmCancel(true)} /> : null}
        </View>
      )}
    </Screen>
  );
}
