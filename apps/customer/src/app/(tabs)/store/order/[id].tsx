// One order: the code to collect it, where it is, the fitting day, the items and the total.
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { stage } from "@autodeck/ui/tokens";
import { customerCanCancelStoreOrder, storeOrderHeadline, storeOrderSteps } from "@autodeck/core";
import { cancelStoreOrder, getStoreCatalogue, listMyStoreOrders, storeErrorText, type StoreOrderView } from "../../../../lib/store-service";
import { addToBag, buyAgainLines, updateBag } from "../../../../lib/store-bag";
import { Facts } from "../../../../ui/choices";
import { Panel, PanelRow, Section, Ticket, panelBox } from "../../../../ui/floor";
import { ObjectHeader } from "../../../../ui/ObjectHeader";
import { onCameBack } from "../../../../lib/came-back";
import { Button, Loading, Notice, Screen, T, rupees } from "../../../../ui/kit";

const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default function StoreOrderScreen() {
  const router = useRouter();
  const { id, placed } = useLocalSearchParams<{ id: string; placed?: string }>();
  const [order, setOrder] = useState<StoreOrderView | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title: string; body: string } | null>(null);

  useFocusEffect(useCallback(() => {
    let alive = true;
    const read = () => listMyStoreOrders().then((list) => { if (alive) setOrder(list.find((o) => o.id === id) ?? null); }, () => { if (alive) setFailed(true); });
    const stop = onCameBack(() => void read());
    void read();
    return () => { alive = false; stop(); };
  }, [id]));

  if (failed && order === undefined) return <Screen header={<ObjectHeader object="gift" title="Your order" />}><Notice title="This order could not load" body="Check your connection and open it again." /></Screen>;
  if (order === undefined) return <Loading />;
  if (order === null) return <Screen header={<ObjectHeader object="gift" title="Your order" />}><Notice title="Order not found" action={<Button kind="quiet" label="My orders" onPress={() => router.navigate("/(tabs)/store/orders")} />} /></Screen>;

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

  const payLine = order.fulfilment === "deliver" ? "Pay when it arrives: UPI or cash." : fitted ? "Pay at the studio before fitting starts." : "Pay at the studio when you collect.";
  return (
    <Screen header={<ObjectHeader object="gift" title={placed && order.status === "placed" ? "Order placed" : storeOrderHeadline(order)} sub={`Order ${order.number}`} />}>
      {showCode ? <Ticket line="Show this at the counter" code={order.collectionCode}><Text style={{ fontSize: 12, lineHeight: 16, color: stage.dimOnNight }}>Anyone you send can collect with it</Text></Ticket> : null}
      {!cancelled ? <View testID="order-steps" style={{ ...panelBox, padding: 14, paddingBottom: 2 }}>
        {steps.map((s, i) => <View key={s.status} accessible accessibilityLabel={`${s.label}${i < at ? ", done" : i === at ? ", now" : ""}`} style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ width: 16, alignItems: "center" }}>
            <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: i <= at ? stage.ember : stage.fieldEdge }} />
            {i < steps.length - 1 ? <View style={{ flex: 1, width: 2, minHeight: 12, backgroundColor: i < at ? stage.ember : stage.fieldEdge }} /> : null}
          </View>
          <Text style={{ flex: 1, marginTop: -2, paddingBottom: 12, fontSize: 14, lineHeight: 19, fontWeight: i === at ? "600" : "400", color: i <= at ? stage.ink : stage.soft }}>{s.label}</Text>
        </View>)}
      </View> : null}
      {error ? <Notice title={error.title} body={error.body} /> : null}
      {fitted && !done ? <Panel><PanelRow object="tools" title="Fitting" sub={order.fittingDay ? `${longDay(order.fittingDay)}, morning. The studio calls to confirm.` : "The studio calls you to fix a day."} /></Panel> : null}
      {order.fulfilment === "deliver" && order.address ? <Panel><PanelRow title="Delivered to" sub={order.address} /></Panel> : null}
      <Section name="Items" gap={8}>
        <Panel>
          {order.lines.map((l) => <PanelRow key={`${l.productId}:${l.variantId}`} title={l.name} sub={[l.variantLabel, l.quantity > 1 ? `${l.quantity} pieces` : null, l.fittedAtStudio ? "Fitting included" : null].filter(Boolean).join(", ") || null} value={rupees(l.linePaise)} />)}
        </Panel>
        <Facts rows={[
          order.deliveryPaise ? { label: "Delivery", value: rupees(order.deliveryPaise) } : null,
          order.discountPaise ? { label: "Discount", value: `-${rupees(order.discountPaise)}` } : null,
          order.exchangeOf ? { label: `Exchanged from ${order.exchangeOf.number}`, value: `-${rupees(order.exchangeOf.creditPaise)}` } : null,
          order.refundedPaise ? { label: "Refunded", value: rupees(order.refundedPaise) } : null,
          order.giftNote ? { label: "Gift note", value: order.giftNote } : null,
          { label: order.paid ? "Paid" : cancelled ? "Total" : "To pay", value: rupees(order.totalPaise), strong: true },
        ]} />
        {!order.paid && !cancelled ? <T role="caption" tone="secondary">{payLine}</T> : null}
        {order.cancelsAt ? <T role="caption" tone="secondary">{`Collect it by ${shortDay(order.cancelsAt)}. After that the order is cancelled.`}</T> : null}
        {canExchange ? <T role="caption" tone="secondary">{`Unused items can be exchanged at the studio until ${shortDay(order.exchangeUntil!)}. Bring them in their packing, with the bill. Opened scents and car care can't come back.`}</T> : null}
      </Section>
      {done && order.lines.some((l) => !l.fittedAtStudio) ? <Button label="Buy again" busy={busy} onPress={() => void buyAgain()} /> : null}
      <Panel>
        {order.invoiceId ? <PanelRow object="document" title="Bill" sub={order.invoiceNumber} word="Open" onPress={() => router.push({ pathname: "/(tabs)/bookings/invoice", params: { invoiceId: order.invoiceId! } })} /> : null}
        <PanelRow object="surface" title="Help with this order" word="Message" onPress={() => router.navigate("/(tabs)/messages")} />
      </Panel>
      {customerCanCancelStoreOrder(order) ? confirmCancel ? <View style={{ gap: 4 }}>
        <T tone="secondary">Cancel this order? Nothing is charged.</T>
        <Button label="Hold to cancel order" hold kind="danger" busy={busy} style={{ alignSelf: "stretch" }} onPress={() => void cancel()} />
        <Button kind="quiet" label="Keep the order" onPress={() => setConfirmCancel(false)} />
      </View> : <Pressable accessibilityRole="button" accessibilityLabel="Cancel this order" onPress={() => setConfirmCancel(true)} style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}><T role="caption" tone="secondary">Cancel this order</T></Pressable> : null}
    </Screen>
  );
}
