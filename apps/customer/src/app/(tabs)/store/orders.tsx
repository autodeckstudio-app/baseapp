// Your orders: on the way or ready first, then the ones that are done.
import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { storeOrderHeadline } from "@autodeck/core";
import { listMyStoreOrders, type StoreOrderView } from "../../../lib/store-service";
import { Panel, PanelRow, Section } from "../../../ui/floor";
import { ObjectHeader } from "../../../ui/ObjectHeader";
import { Button, Loading, Notice, Screen, rupees } from "../../../ui/kit";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

export default function StoreOrdersScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<StoreOrderView[] | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(useCallback(() => {
    let alive = true;
    listMyStoreOrders().then((o) => { if (alive) setOrders(o); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []));

  const header = <ObjectHeader object="document" title="Your orders" />;
  if (failed && !orders) return <Screen header={header}><Notice title="Orders could not load" body="Check your connection and open this page again." /></Screen>;
  if (!orders) return <Loading />;
  if (!orders.length) return <Screen header={header}><Notice title="No orders yet" body="Orders from the store appear here." action={<Button kind="quiet" label="Go to the store" onPress={() => router.navigate("/(tabs)/store")} />} /></Screen>;

  const over = (o: StoreOrderView) => o.status === "completed" || o.status === "cancelled";
  const row = (o: StoreOrderView) => {
    const first = o.lines[0]?.name ?? "Store order", more = o.lines.length - 1;
    return <PanelRow key={o.id} object="gift" title={more > 0 ? `${first} and ${more} more` : first} sub={`${storeOrderHeadline(o)}, ${day(o.updatedAt)}`} value={rupees(o.totalPaise)} label={`${first}, ${storeOrderHeadline(o)}, order ${o.number}`} onPress={() => router.push({ pathname: "/(tabs)/store/order/[id]", params: { id: o.id } })} />;
  };
  const open = orders.filter((o) => !over(o)), past = orders.filter(over);
  return (
    <Screen header={header}>
      {open.length ? <Section name="Now"><Panel>{open.map(row)}</Panel></Section> : null}
      {past.length ? <Section name="Before"><Panel>{past.map(row)}</Panel></Section> : null}
    </Screen>
  );
}
