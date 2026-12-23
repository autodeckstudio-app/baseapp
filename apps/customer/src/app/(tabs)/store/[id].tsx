// Store item (phase 5 design): what it is, choose a size or colour, add to bag.
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { getStoreCatalogue, type StoreItemView } from "../../../lib/store-service";
import { addToBag, addViewed, updateBag, useBag } from "../../../lib/store-bag";
import { ChoicePill, Stepper } from "../../../ui/store-bits";
import { Button, Kicker, Loading, Notice, Pane, Row, Screen, T, rupees } from "../../../ui/kit";

export default function StoreItemScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const bag = useBag();
  const [item, setItem] = useState<StoreItemView | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [variant, setVariant] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  useFocusEffect(useCallback(() => {
    let alive = true;
    getStoreCatalogue().then((c) => {
      if (!alive) return;
      const p = c.open ? c.products.find((x) => x.id === id) ?? null : null;
      setItem(p);
      if (p) void addViewed(p.id);
      const first = p?.variants.find((v) => !v.soldOut);
      setVariant((cur) => cur ?? first?.id ?? null);
    }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [id]));

  if (failed && item === undefined) return <Screen appBar="Store"><Notice title="This item could not load" body="Check your connection and open it again." /></Screen>;
  if (item === undefined) return <Loading />;
  if (item === null) return <Screen appBar="Store"><Notice title="This item is not in the store now" action={<Button kind="quiet" label="Back to the store" onPress={() => router.navigate("/(tabs)/store")} />} /></Screen>;

  const allSold = item.variants.every((v) => v.soldOut);
  const inBag = bag.reduce((s, l) => s + l.quantity, 0);
  const add = () => {
    if (!variant) return;
    updateBag((b) => addToBag(b, { productId: item.id, variantId: variant, quantity: qty }));
    setAdded(true);
  };

  return (
    <Screen appBar="Store">
      <View style={{ gap: 6 }}>
        <Kicker>{[item.fittedAtStudio ? "Mods · fitted at the studio" : item.department, item.limitedCount ? `limited drop, ${item.limitedCount} made` : null].filter(Boolean).join(" · ")}</Kicker>
        <T role="title">{item.name}</T>
        {item.blurb ? <T tone="secondary">{item.blurb}</T> : null}
        <T role="heading">{item.fittedAtStudio ? `${rupees(item.pricePaise)} fitted` : rupees(item.pricePaise)}</T>
      </View>
      {item.variants.length > 1 || item.variants[0]?.label ? (
        <View style={{ gap: 8 }}>
          <Kicker>Choose</Kicker>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {item.variants.map((v) => (
              <ChoicePill key={v.id} label={v.soldOut ? `${v.label} · sold out` : v.label} on={variant === v.id} disabled={v.soldOut} onPress={() => { setVariant(v.id); setAdded(false); }} />
            ))}
          </View>
        </View>
      ) : null}
      {!allSold ? (
        <View style={{ gap: 8 }}>
          <Kicker>How many</Kicker>
          <Stepper value={qty} onChange={(n) => { setQty(n); setAdded(false); }} label={item.name} />
        </View>
      ) : null}
      {item.fittedAtStudio ? (
        <Pane pad="gap">
          <Row title="Fitted at the studio" detail="Pick a day at checkout. The studio confirms it. Pay before fitting starts." last />
        </Pane>
      ) : null}
      {item.facts.length ? (
        <View style={{ gap: 8 }}>
          <Kicker>Good to know</Kicker>
          <Pane pad="gap">
            {item.facts.map((f, i) => <Row key={f.label} title={f.label} detail={f.value} detailTone="secondary" last={i === item.facts.length - 1} />)}
          </Pane>
        </View>
      ) : null}
      {allSold ? (
        <Notice title="Sold out" body="This item is sold out for now." />
      ) : (
        <View style={{ gap: 4 }}>
          <Button label={`Add to bag · ${rupees(item.pricePaise * qty)}`} disabled={!variant} style={{ alignSelf: "stretch" }} onPress={add} />
          {added || inBag ? <Button kind="quiet" label={added ? "Added. View bag" : "View bag"} onPress={() => router.push("/(tabs)/store/bag")} /> : null}
        </View>
      )}
    </Screen>
  );
}
