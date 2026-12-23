// My orders (phase 5 design): orders on the way or ready first, then past orders.
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { storeOrderHeadline } from "@autodeck/core";
import { listMyStoreOrders, type StoreOrderView } from "../../../lib/store-service";
import { Button, Loading, Notice, PageHeader, Pane, Row, Screen, rupees, SectionTitle } from "../../../ui/kit";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function orderSummary(o: StoreOrderView): string {
  const items = o.lines.reduce((s, l) => s + l.quantity, 0);
  return `${items} ${items === 1 ? "item" : "items"} · ${rupees(o.totalPaise)}`;
}

export default function StoreOrdersScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<StoreOrderView[] | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(useCallback(() => {
    let alive = true;
    listMyStoreOrders().then((o) => { if (alive) setOrders(o); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []));

  const header = <PageHeader title="My orders" />;
  if (failed && !orders) return <Screen appBar="My orders" header={header}><Notice title="Orders could not load" body="Check your connection and open this page again." /></Screen>;
  if (!orders) return <Loading />;
  if (!orders.length) return <Screen appBar="My orders" header={header}><Notice title="No orders yet" body="Orders from the store appear here." action={<Button kind="quiet" label="Go to the store" onPress={() => router.navigate("/(tabs)/store")} />} /></Screen>;

  const open = orders.filter((o) => o.status !== "completed" && o.status !== "cancelled");
  const past = orders.filter((o) => o.status === "completed" || o.status === "cancelled");
  const go = (o: StoreOrderView) => router.push({ pathname: "/(tabs)/store/order/[id]", params: { id: o.id } });

  return (
    <Screen appBar="My orders" header={header}>
      {open.length ? (
        <View style={{ gap: 8 }}>
          <SectionTitle>Now</SectionTitle>
          <Pane pad="gap">
            {open.map((o, i) => <Row key={o.id} title={`${storeOrderHeadline(o)} · ${o.number}`} detail={orderSummary(o)} last={i === open.length - 1} onPress={() => go(o)} />)}
          </Pane>
        </View>
      ) : null}
      {past.length ? (
        <View style={{ gap: 8 }}>
          <SectionTitle>Past orders</SectionTitle>
          <Pane pad="gap">
            {past.map((o, i) => <Row key={o.id} title={`${storeOrderHeadline(o)} ${day(o.updatedAt)}`} detail={`${o.number} · ${orderSummary(o)}`} last={i === past.length - 1} onPress={() => go(o)} />)}
          </Pane>
        </View>
      ) : null}
    </Screen>
  );
}
