// Checkout (phase 5 design): how you get it, a fitting day for mods, then place the order.
// First version (owner, 16 Dec 2026): pay at the studio when you collect, or when it arrives.
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { StoreFulfilment } from "@autodeck/core";
import { getStoreCatalogue, placeStoreOrder, storeErrorText, type StoreCatalogueView } from "../../../lib/store-service";
import { bagRows, bagTotals, fittingDayOptions, newClientKey, updateBag, useBag } from "../../../lib/store-bag";
import { ChoicePill } from "../../../ui/store-bits";
import { Button, Field, Loading, Notice, PageHeader, Pane, Row, Screen, T, rupees, SectionTitle } from "../../../ui/kit";

export default function CheckoutScreen() {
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
  // One key per checkout: a retry after a dropped connection returns the same order, never a second one.
  const [clientKey] = useState(newClientKey);
  const [days] = useState(() => fittingDayOptions(Date.now()));

  useFocusEffect(useCallback(() => {
    let alive = true;
    setCat(null);
    setFailed(false);
    getStoreCatalogue().then((c) => { if (alive) setCat(c); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []));

  const header = <PageHeader title="Checkout" />;
  if (failed && !cat) return <Screen appBar="Checkout" header={header}><Notice title="Checkout could not load" body="Check your connection and try again." /></Screen>;
  if (!cat) return <Loading />;
  if (!cat.open) return <Screen appBar="Checkout" header={header}><Notice title="Store not open yet" /></Screen>;
  const rows = bagRows(bag, cat.products);
  if (!rows.length || rows.some((r) => r.soldOut)) {
    return <Screen appBar="Checkout" header={header}><Notice title="Check your bag first" body="Something in your bag changed." action={<Button kind="quiet" label="Go to bag" onPress={() => router.navigate("/(tabs)/store/bag")} />} /></Screen>;
  }
  const canDeliver = cat.deliveryPaise !== null;
  const t = bagTotals(rows, how, cat.deliveryPaise);
  const canWrap = rows.some((r) => !r.item?.fittedAtStudio);
  const wrap = gift && canWrap;
  const ready = (how === "collect" || address.trim().length >= 8) && (!wrap || giftNote.trim().length > 0);
  const addressOk = how === "collect" || address.trim().length >= 8;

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
      router.replace({ pathname: "/(tabs)/store/order/[id]", params: { id: order.id, placed: "1" } });
    } catch (e) {
      setError(storeErrorText(e));
      setBusy(false);
    }
  };

  return (
    <Screen appBar="Checkout" header={header}>
      <View style={{ gap: 8 }}>
        <SectionTitle>How you get it</SectionTitle>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <ChoicePill label="Collect at studio · Free" on={how === "collect"} onPress={() => setHow("collect")} />
          <ChoicePill label={canDeliver ? `Deliver to me · ${rupees(cat.deliveryPaise ?? 0)}` : "Delivery not available"} on={how === "deliver"} disabled={!canDeliver} onPress={() => setHow("deliver")} />
        </View>
        {how === "deliver" ? (
          <Field label="Delivery address in Ahmedabad" value={address} onChangeText={setAddress} maxLength={300} multiline placeholder="House, street, area and pincode" error={address && !addressOk ? "Add the full address." : undefined} />
        ) : (
          <T role="caption" tone="secondary">We tell you when it is ready. Show your order code at the counter.</T>
        )}
      </View>
      {t.needsFitting ? (
        <View style={{ gap: 8 }}>
          <SectionTitle>Fitting day for your mod</SectionTitle>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {days.map((d) => <ChoicePill key={d.value} label={d.label} on={day === d.value} onPress={() => setDay(day === d.value ? null : d.value)} />)}
          </View>
          <T role="caption" tone="secondary">Drop the car off in the morning. The studio calls to confirm the day.</T>
        </View>
      ) : null}
      {canWrap ? (
        <View style={{ gap: 8 }}>
          <SectionTitle>Is it a gift?</SectionTitle>
          <View style={{ flexDirection: "row" }}><ChoicePill role="checkbox" label="Wrap it · Free" on={gift} onPress={() => setGift(!gift)} /></View>
          {gift ? <Field label="Note to write on it" value={giftNote} onChangeText={setGiftNote} maxLength={200} multiline placeholder="Happy birthday, Papa." /> : null}
        </View>
      ) : null}
      <Field label="Note for the studio (optional)" value={note} onChangeText={setNote} maxLength={300} />
      <View style={{ gap: 8 }}>
        <SectionTitle>Summary</SectionTitle>
        <Pane pad="gap">
          <Row title={`Items (${t.count})`} detail={rupees(t.itemsPaise)} />
          {how === "deliver" ? <Row title="Delivery" detail={rupees(t.deliveryPaise)} /> : null}
          {t.needsFitting ? <Row title="Fitting" detail="Included" /> : null}
          <Row title="Total" detail={rupees(t.totalPaise)} last />
        </Pane>
        <T role="caption" tone="secondary">{how === "deliver" ? "Pay when it arrives: UPI or cash." : t.needsFitting ? "Pay at the studio before fitting starts: UPI or cash." : "Pay at the studio when you collect: UPI or cash. We keep it for 7 days once it is ready."}</T>
      </View>
      <T role="caption" tone="secondary">Unused items can be exchanged within 7 days. No money back unless the item is faulty or wrong.</T>
      {error ? <Notice title="Order not placed" body={error} /> : null}
      <Button label={`Place order · ${rupees(t.totalPaise)}`} busy={busy} disabled={!ready} style={{ alignSelf: "stretch" }} onPress={() => void place()} />
    </Screen>
  );
}
