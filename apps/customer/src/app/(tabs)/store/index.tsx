// Store (phase 5 design): made by the studio. Customers order here and pay at the studio or on delivery.
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { STORE_DEPARTMENTS, type StoreDepartment } from "@autodeck/core";
import { getStoreCatalogue, type StoreCatalogueView, type StoreItemView } from "../../../lib/store-service";
import { clearViewed, useBag, useViewed } from "../../../lib/store-bag";
import { ChoicePill } from "../../../ui/store-bits";
import { Kicker, LinkAction, Loading, Notice, PageHeader, Pane, Row, Screen, T, Button, rupees, SectionTitle } from "../../../ui/kit";

export function storeItemDetail(p: StoreItemView): string {
  const price = rupees(p.pricePaise);
  if (p.variants.every((v) => v.soldOut)) return `${price} · sold out`;
  return p.fittedAtStudio ? `${price} fitted` : price;
}

export default function StoreScreen() {
  const router = useRouter();
  const bag = useBag();
  const viewed = useViewed();
  const [cat, setCat] = useState<StoreCatalogueView | null>(null);
  const [failed, setFailed] = useState(false);
  const [dept, setDept] = useState<StoreDepartment | "All">("All");

  useFocusEffect(useCallback(() => {
    let alive = true;
    setFailed(false);
    getStoreCatalogue().then((c) => { if (alive) setCat(c); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []));

  const count = bag.reduce((s, l) => s + l.quantity, 0);
  const header = <PageHeader title="Store" sub="Made by the studio. Collect it or we deliver." />;
  const ordersRow = <Row title="My orders" detail="Track, collect and cancel" last onPress={() => router.push("/(tabs)/store/orders")} />;

  if (failed && !cat) return <Screen appBar="Store" header={header}><Notice title="The store could not load" body="Check your connection and open this page again." /></Screen>;
  if (!cat) return <Loading />;
  if (!cat.open) {
    return (
      <Screen appBar="Store" header={header}>
        <Notice title="The store opens soon" body="Scents, tees and mods made by the studio. We'll let you know when it opens." />
        <Pane pad="gap">{ordersRow}</Pane>
      </Screen>
    );
  }

  const depts = STORE_DEPARTMENTS.filter((d) => cat.products.some((p) => p.department === d));
  const shown = cat.products.filter((p) => dept === "All" || p.department === dept);
  const groups = (dept === "All" ? depts : [dept]).map((d) => ({ d, items: shown.filter((p) => p.department === d) })).filter((g) => g.items.length);

  const open = (id: string) => router.push({ pathname: "/(tabs)/store/[id]", params: { id } });
  const seen = viewed.flatMap((id) => cat.products.filter((p) => p.id === id));
  const drop = cat.products.find((p) => p.limitedCount && p.variants.some((v) => !v.soldOut));

  return (
    <Screen appBar="Store" header={header}>
      {count ? <Button label={`View bag · ${count} ${count === 1 ? "item" : "items"}`} style={{ alignSelf: "stretch" }} onPress={() => router.push("/(tabs)/store/bag")} /> : null}
      {seen.length && dept === "All" ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <SectionTitle>Recently viewed</SectionTitle>
            <LinkAction label="Clear" onPress={clearViewed} />
          </View>
          <Pane pad="gap">
            {seen.slice(0, 3).map((p, i, l) => <Row key={p.id} title={p.name} detail={storeItemDetail(p)} detailTone="secondary" last={i === l.length - 1} onPress={() => open(p.id)} />)}
          </Pane>
        </View>
      ) : null}
      {drop && dept === "All" ? (
        <Pane pad="inset">
          <View style={{ gap: 8 }}>
            <Kicker>{`Limited drop · ${drop.limitedCount} made`}</Kicker>
            <T role="heading">{drop.name}</T>
            <T tone="secondary">{[drop.blurb, rupees(drop.pricePaise)].filter(Boolean).join(" ")}</T>
            <Button kind="quiet" label="Shop the drop" onPress={() => open(drop.id)} />
          </View>
        </Pane>
      ) : null}
      {depts.length > 1 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(["All", ...depts] as const).map((d) => <ChoicePill key={d} label={d} on={dept === d} onPress={() => setDept(d)} />)}
        </View>
      ) : null}
      {groups.length ? groups.map(({ d, items }) => (
        <View key={d} style={{ gap: 8 }}>
          <SectionTitle>{d === "Mods" ? "Mods, fitted here" : d}</SectionTitle>
          <Pane pad="gap">
            {items.map((p, i) => (
              <Row key={p.id} title={p.name} detail={storeItemDetail(p)} detailTone="secondary" last={i === items.length - 1} onPress={() => open(p.id)} />
            ))}
          </Pane>
        </View>
      )) : <T tone="secondary">Nothing here right now.</T>}
      <View style={{ gap: 8 }}>
        <SectionTitle>How it works</SectionTitle>
        <Pane pad="gap">
          <Row title="Collect free" detail="At the studio. Pay when you collect." />
          <Row title="Delivery" detail={cat.deliveryPaise !== null ? `In Ahmedabad · ${rupees(cat.deliveryPaise)}. Pay when it arrives.` : "Not available right now"} />
          <Row title="Fitting" detail="Mods are fitted at the studio. Pick a day at checkout. Pay before fitting starts." />
          <Row title="Gift it" detail="Wrapped at the studio, with your note. Choose it at checkout." />
          <Row title="Exchange" detail="Within 7 days, unused and in its packing. Fitted parts and opened scents or car care can't come back." />
          <Row title="Faulty or wrong item" detail="Refunded in full." last />
        </Pane>
      </View>
      <Pane pad="gap">{ordersRow}</Pane>
    </Screen>
  );
}
