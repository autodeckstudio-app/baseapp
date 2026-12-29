// One item on the shelf: choose a size or colour, how many, and put it in the bag.
import { useCallback, useState } from "react";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { getStoreCatalogue, type StoreItemView } from "../../../lib/store-service";
import { addToBag, addViewed, updateBag, useBag } from "../../../lib/store-bag";
import { SHELF_OBJECT, Stepper } from "../../../ui/store-bits";
import { Choice, Choices, Facts } from "../../../ui/choices";
import { Panel, PanelRow, Section } from "../../../ui/floor";
import { Dock, DOCK_ROOM } from "../../../ui/Dock";
import { travel } from "../../../ui/touches";
import { ObjectHeader } from "../../../ui/ObjectHeader";
import { Button, Loading, Notice, Screen, T, rupees } from "../../../ui/kit";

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
    setItem((cur) => (cur && cur.id !== id ? undefined : cur));
    setAdded(false);
    getStoreCatalogue().then((c) => {
      if (!alive) return;
      const p = c.open ? c.products.find((x) => x.id === id) ?? null : null;
      setItem(p);
      if (p) void addViewed(p.id);
      const free = p?.variants.filter((v) => !v.soldOut) ?? [];
      setVariant((cur) => (free.some((v) => v.id === cur) ? cur : free[0]?.id ?? null));
    }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [id]));

  const plain = <ObjectHeader object="gift" title="The studio shelf" />;
  if (failed && item === undefined) return <Screen header={plain}><Notice title="This item could not load" body="Check your connection and open it again." /></Screen>;
  if (item === undefined) return <Loading />;
  if (item === null) return <Screen header={plain}><Notice title="This item is not in the store now" action={<Button kind="quiet" label="Back to the store" onPress={() => router.navigate("/(tabs)/store")} />} /></Screen>;

  const allSold = item.variants.every((v) => v.soldOut);
  const inBag = bag.reduce((s, l) => s + l.quantity, 0);
  const seeBag = () => router.push("/(tabs)/store/bag");
  const add = () => {
    if (!variant) return;
    updateBag((b) => addToBag(b, { productId: item.id, variantId: variant, quantity: qty }));
    setAdded(true);
    travel("dock-main", "bar-bag");
  };
  const choices = item.variants.length > 1 || !!item.variants[0]?.label;

  return (
    <Screen bottomClearance={allSold ? 96 : DOCK_ROOM}
      header={<ObjectHeader object={SHELF_OBJECT[item.department]} title={item.name} sub={item.limitedCount ? `Only ${item.limitedCount} made` : item.blurb || null} />}
      dock={allSold ? null : <Dock price={rupees(item.pricePaise * qty)} sub={item.fittedAtStudio ? "Fitting and tax included" : "Tax included"} main={added ? { label: "See your bag", onPress: seeBag, done: true } : { label: "Add to bag", onPress: add, disabled: !variant }} />}
    >
      {item.limitedCount && item.blurb ? <T tone="secondary">{item.blurb}</T> : null}
      {allSold ? <Notice title="Sold out" body="This item is sold out for now." /> : null}
      {choices ? <Section name="Choose">
        <Choices label="Choose">{item.variants.map((v) => <Choice key={v.id} title={v.label} sub={v.soldOut ? "Sold out" : "In stock"} on={variant === v.id} disabled={v.soldOut} onPress={() => { setVariant(v.id); setAdded(false); }} />)}</Choices>
      </Section> : null}
      {!allSold ? <Panel>
        <PanelRow title="How many" trailing={<Stepper value={qty} onChange={(n) => { setQty(n); setAdded(false); }} label={item.name} />} />
        {inBag ? <PanelRow title={added ? "Added to your bag" : "In your bag"} sub={`${inBag} ${inBag === 1 ? "item" : "items"}`} word="Open" onPress={seeBag} /> : null}
      </Panel> : null}
      {item.fittedAtStudio ? <Panel><PanelRow object="tools" title="Fitted at the studio" sub="Pick a day when you order. Pay before fitting starts." /></Panel> : null}
      {item.facts.length ? <Section name="Good to know"><Facts rows={item.facts} /></Section> : null}
    </Screen>
  );
}
