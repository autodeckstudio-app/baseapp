// Order (phase 5 design): where it is, the code to collect it, the fitting day, the items and the total.
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useExperienceTheme } from "@autodeck/ui/native";
import { customerCanCancelStoreOrder, storeOrderHeadline, storeOrderSteps } from "@autodeck/core";
import { cancelStoreOrder, getStoreCatalogue, listMyStoreOrders, storeErrorText, type StoreOrderView } from "../../../../lib/store-service";
import { addToBag, buyAgainLines, updateBag } from "../../../../lib/store-bag";
import { Button, Kicker, LinkAction, Loading, Notice, PageHeader, Pane, Row, Screen, T, rupees } from "../../../../ui/kit";

const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default function StoreOrderScreen() {
  const router = useRouter();
  const { colors } = useExperienceTheme();
  const { id, placed } = useLocalSearchParams<{ id: string; placed?: string }>();
  const [order, setOrder] = useState<StoreOrderView | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title: string; body: string } | null>(null);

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
  const showCode = order.channel === "app" && order.fulfilment === "collect" && !cancelled && order.status !== "completed";
  const cancel = async () => {
    setBusy(true);
    setError(null);
    try { setOrder(await cancelStoreOrder(order.id)); setConfirmCancel(false); } catch (e) { setError({ title: "Not cancelled", body: storeErrorText(e) }); }
    setBusy(false);
  };
  const fitted = order.lines.some((l) => l.fittedAtStudio);
  const done = cancelled || order.status === "completed";
  const canExchange = order.status === "completed" && !!order.exchangeUntil && Date.parse(order.exchangeUntil) > Date.now() && !fitted;
  const buyAgain = async () => {
    setBusy(true);
    setError(null);
    try {
      const cat = await getStoreCatalogue();
      const lines = cat.open ? buyAgainLines(order.lines, cat.products) : [];
      if (lines.length) { updateBag((b) => lines.reduce(addToBag, b)); router.navigate("/(tabs)/store/bag"); }
      else setError({ title: "Not in the store now", body: "These items are sold out or no longer sold." });
    } catch (e) { setError({ title: "The store could not load", body: storeErrorText(e) }); }
    setBusy(false);
  };

  return (
    <Screen appBar="Order" header={<PageHeader title={placed && order.status === "placed" ? "Order placed" : storeOrderHeadline(order)} sub={[order.number, order.fulfilment === "deliver" ? order.address : "At the studio"].filter(Boolean).join(", ")} />}>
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
      {fitted && !done ? (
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
          {order.discountPaise ? <Row title="Discount" detail={`-${rupees(order.discountPaise)}`} detailTone="secondary" /> : null}
          {order.exchangeOf ? <Row title={`Exchanged from ${order.exchangeOf.number}`} detail={`-${rupees(order.exchangeOf.creditPaise)}`} detailTone="secondary" /> : null}
          {order.refundedPaise ? <Row title="Refunded" detail={rupees(order.refundedPaise)} detailTone="secondary" /> : null}
          {order.giftNote ? <Row title="Gift wrapped" detail={order.giftNote} detailTone="secondary" /> : null}
          <Row title={order.paid ? "Paid" : "To pay"} detail={rupees(order.totalPaise)} last />
        </Pane>
        {!order.paid && !cancelled ? <T role="caption" tone="secondary">{order.fulfilment === "deliver" ? "Pay when it arrives: UPI or cash." : fitted ? "Pay at the studio before fitting starts." : "Pay at the studio when you collect."}</T> : null}
        {order.cancelsAt ? <T role="caption" tone="secondary">{`Collect it by ${shortDay(order.cancelsAt)}. After that the order is cancelled.`}</T> : null}
        {canExchange ? <T role="caption" tone="secondary">{`Unused items can be exchanged at the studio until ${shortDay(order.exchangeUntil!)}. Bring them in their packing, with the bill. Opened scents and car care can't come back.`}</T> : null}
      </View>
      {error ? <Notice title={error.title} body={error.body} /> : null}
      {confirmCancel ? (
        <View style={{ gap: 4 }}>
          <T>Cancel this order? Nothing is charged.</T>
          <Button label="Hold to cancel order" hold kind="danger" busy={busy} style={{ alignSelf: "stretch" }} onPress={() => void cancel()} />
          <Button kind="quiet" label="Keep the order" onPress={() => setConfirmCancel(false)} />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {done && order.lines.some((l) => !l.fittedAtStudio) ? <Button label="Buy again" kind="quiet" busy={busy} onPress={() => void buyAgain()} /> : null}
          {order.invoiceId ? <LinkAction label={`See the bill ${order.invoiceNumber ?? ""}`.trim()} onPress={() => router.push({ pathname: "/(tabs)/bookings/invoice", params: { invoiceId: order.invoiceId! } })} /> : null}
          <LinkAction label="Help with this order" onPress={() => router.navigate("/(tabs)/messages")} />
          {customerCanCancelStoreOrder(order) ? <LinkAction label="Cancel order" onPress={() => setConfirmCancel(true)} /> : null}
        </View>
      )}
    </Screen>
  );
}
