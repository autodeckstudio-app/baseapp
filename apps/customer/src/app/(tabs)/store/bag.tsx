// Your bag, and the order, on one page: what you are buying, how you want it, then place the order.
// Prices come from the latest store list. First version (owner, 16 Dec 2026): pay at the studio when you collect, or when it arrives.
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { StoreFulfilment } from "@autodeck/core";
import { getStoreCatalogue, placeStoreOrder, storeErrorText, type StoreCatalogueView } from "../../../lib/store-service";
import { bagRows, bagTotals, fittingDayOptions, newClientKey, setBagQuantity, updateBag, useBag } from "../../../lib/store-bag";
import { SHELF_OBJECT, Stepper } from "../../../ui/store-bits";
import { Choice, Choices, OnOff, PickBox } from "../../../ui/choices";
import { Panel, PanelRow, Section } from "../../../ui/floor";
import { Dock, DOCK_ROOM } from "../../../ui/Dock";
import { ObjectHeader } from "../../../ui/ObjectHeader";
import { Button, Field, LinkAction, Loading, Notice, Screen, T, rupees } from "../../../ui/kit";

export default function BagScreen() {
  const router = useRouter();
  const bag = useBag();
  const [cat, setCat] = useState<StoreCatalogueView | null>(null);
  const [failed, setFailed] = useState(false);
  const [how, setHow] = useState<StoreFulfilment>("collect");
  const [address, setAddress] = useState("");
  const [day, setDay] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [gift, setGift] = useState(false);
  const [giftNote, setGiftNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One key per order: a retry after a dropped connection returns the same order, never a second one.
  const [clientKey, setClientKey] = useState(newClientKey);
  const [days] = useState(() => fittingDayOptions(Date.now()));

  useFocusEffect(useCallback(() => {
    let alive = true;
    setCat(null);
    setFailed(false);
    getStoreCatalogue().then((c) => { if (alive) setCat(c); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []));

  const header = <ObjectHeader object="gift" title="Your bag" sub={bag.length ? "Collect it, or we bring it" : null} />;
  if (!bag.length) return <Screen header={header}><Notice title="Your bag is empty" body="Scents, tees and car care from the studio." action={<Button kind="quiet" label="Go to the store" onPress={() => router.navigate("/(tabs)/store")} />} /></Screen>;
  if (failed && !cat) return <Screen header={header}><Notice title="Prices could not load" body="Check your connection and open your bag again." /></Screen>;
  if (!cat) return <Loading />;

  const rows = bagRows(bag, cat.open ? cat.products : []);
  const canDeliver = cat.deliveryPaise !== null;
  const t = bagTotals(rows.filter((r) => !r.soldOut), how, cat.deliveryPaise);
  const blocked = rows.some((r) => r.soldOut);
  const canWrap = rows.some((r) => !r.item?.fittedAtStudio);
  const wrap = gift && canWrap;
  const addressOk = how === "collect" || address.trim().length >= 8;
  const missing = blocked ? "Take out what is sold out" : !addressOk ? "Add your full address" : wrap && !giftNote.trim() ? "Write the gift note" : null;
  const ready = cat.open && t.count > 0 && !missing;

  const place = async () => {
    if (busy || !ready) return;
    setBusy(true);
    setError(null);
    try {
      const order = await placeStoreOrder({
        lines: bag.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity })),
        fulfilment: how, clientKey,
        ...(how === "deliver" ? { address: address.trim() } : {}),
        ...(t.needsFitting && day ? { fittingDay: day } : {}),
        ...(wrap ? { giftNote: giftNote.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      updateBag(() => []);
      setClientKey(newClientKey());
      setBusy(false);
      router.replace({ pathname: "/(tabs)/store/order/[id]", params: { id: order.id, placed: "1" } });
    } catch (e) {
      setError(storeErrorText(e));
      setBusy(false);
    }
  };

  const items = <Panel testID="bag-items">
    {rows.map((r) => {
      const set = (n: number) => updateBag((b) => setBagQuantity(b, r.line.productId, r.line.variantId, n));
      return <PanelRow key={`${r.line.productId}:${r.line.variantId}`} object={r.item ? SHELF_OBJECT[r.item.department] : "gift"} title={r.item?.name ?? "Item no longer in the store"} sub={[r.variantLabel, r.soldOut ? "Sold out" : r.item ? rupees(r.linePaise) : null].filter(Boolean).join(", ")}
        trailing={r.soldOut ? <LinkAction label="Remove" onPress={() => set(0)} /> : <Stepper value={r.line.quantity} onChange={set} label={r.item?.name ?? "item"} />}>
        {r.soldOut ? null : <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${r.item?.name ?? "item"}`} hitSlop={8} onPress={() => set(0)} style={{ alignSelf: "flex-start", paddingVertical: 4 }}><T role="caption" tone="accent">Remove</T></Pressable>}
      </PanelRow>;
    })}
  </Panel>;
  if (!cat.open) return <Screen header={header}><Notice title="The store is closed right now" body="Your bag stays here until it opens." /></Screen>;

  return (
    <Screen header={header} bottomClearance={DOCK_ROOM}
      dock={<Dock price={rupees(t.totalPaise)} sub={missing ?? (how === "deliver" ? "Pay when it arrives" : t.needsFitting ? "Pay before fitting starts" : "Pay when you collect")} main={{ label: "Place order", onPress: () => void place(), disabled: !ready, busy }} />}
    >
      {error ? <Notice title="Order not placed" body={error} /> : null}
      {items}
      <Section name="How do you want it?">
        <Choices label="How do you want it?">
          <Choice title="Collect at the studio" sub="Kept 7 days once it is ready" value="Free" on={how === "collect"} onPress={() => setHow("collect")} />
          <Choice title="Bring it to me" sub={canDeliver ? "In Ahmedabad" : "Not available right now"} value={canDeliver ? (cat.deliveryPaise ? rupees(cat.deliveryPaise) : "Free") : null} on={how === "deliver"} disabled={!canDeliver} onPress={() => setHow("deliver")} />
        </Choices>
        {how === "deliver" ? <Field label="Delivery address in Ahmedabad" value={address} onChangeText={setAddress} maxLength={300} multiline placeholder="House, street, area and pincode" error={address && !addressOk ? "Add the full address." : undefined} /> : null}
      </Section>
      {t.needsFitting ? <Section name="Fitting day">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {days.map((d) => <PickBox key={d.value} label={d.label} on={day === d.value} third onPress={() => setDay(day === d.value ? null : d.value)}><T>{d.label}</T></PickBox>)}
        </View>
        <T role="caption" tone="secondary">Drop the car off in the morning. The studio calls to confirm the day.</T>
      </Section> : null}
      {canWrap ? <View style={{ gap: 10 }}>
        <Panel><PanelRow object="gift" title="Wrap it as a gift" sub="Free, with your note" trailing={<OnOff value={gift} label="Wrap it as a gift" onChange={setGift} />} /></Panel>
        {gift ? <Field label="Note to write on it" value={giftNote} onChangeText={setGiftNote} maxLength={200} multiline placeholder="Happy birthday, Papa." /> : null}
      </View> : null}
      <Field label="Note for the studio (optional)" value={note} onChangeText={setNote} maxLength={300} />
      <T role="caption" tone="secondary">Pay by UPI or cash. Unused items can be exchanged within 7 days. No money back unless the item is faulty or wrong.</T>
    </Screen>
  );
}
