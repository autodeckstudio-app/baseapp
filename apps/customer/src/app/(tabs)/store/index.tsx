// The studio shelf: what the studio makes and sells. Customers order here and pay at the studio or on delivery.
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { STORE_DEPARTMENTS, type StoreDepartment } from "@autodeck/core";
import { getStoreCatalogue, type StoreCatalogueView, type StoreItemView } from "../../../lib/store-service";
import { clearViewed, useBag, useViewed } from "../../../lib/store-bag";
import { ChoicePill, SHELF_OBJECT } from "../../../ui/store-bits";
import { Facts } from "../../../ui/choices";
import { Panel, PanelRow, Section } from "../../../ui/floor";
import { ObjectScene } from "../../../ui/ObjectScene";
import { StageWords } from "../../../ui/stage";
import { LinkAction, Loading, Notice, Screen, T, rupees } from "../../../ui/kit";

const gone = (p: StoreItemView) => p.variants.every((v) => v.soldOut);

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
  const scene = (sub: string) => ({ bar, gutter }: { bar: React.ReactNode; gutter: number }) => <ObjectScene picture="store" bar={bar} gutter={gutter} testID="scene-store">
    <StageWords title="The studio shelf" sub={count && cat?.open ? `${count} ${count === 1 ? "item" : "items"} in your bag` : sub} main={count && cat?.open ? { label: "See your bag", onPress: () => router.push("/(tabs)/store/bag") } : null} />
  </ObjectScene>;
  const orders = <Panel><PanelRow testID="store-orders" object="document" title="Your orders" sub="Track, collect and cancel" word="Open" onPress={() => router.push("/(tabs)/store/orders")} /></Panel>;

  if (failed && !cat) return <Screen scene={scene("Made by the studio")}><Notice title="The store could not load" body="Check your connection and open this page again." /></Screen>;
  if (!cat) return <Loading />;
  if (!cat.open) return <Screen scene={scene("Opening soon")}>
    <T tone="secondary">Scents, tees and car care made by the studio. We tell you when it opens.</T>
    {orders}
  </Screen>;

  const depts = STORE_DEPARTMENTS.filter((d) => cat.products.some((p) => p.department === d));
  const shown = cat.products.filter((p) => dept === "All" || p.department === dept);
  const groups = (dept === "All" ? depts : [dept]).map((d) => ({ d, items: shown.filter((p) => p.department === d) })).filter((g) => g.items.length);
  const seen = viewed.flatMap((id) => cat.products.filter((p) => p.id === id));
  const drop = cat.products.find((p) => p.limitedCount && p.variants.some((v) => !v.soldOut));
  const row = (p: StoreItemView) => <PanelRow key={p.id} object={SHELF_OBJECT[p.department]} title={p.name} sub={gone(p) ? "Sold out" : p.fittedAtStudio ? "Fitting included" : p.blurb || null} value={rupees(p.pricePaise)} label={[p.name, rupees(p.pricePaise), gone(p) ? "sold out" : null].filter(Boolean).join(", ")} onPress={() => router.push({ pathname: "/(tabs)/store/[id]", params: { id: p.id } })} />;

  return (
    <Screen scene={scene("Collect it, or we bring it to you")}>
      {depts.length > 1 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(["All", ...depts] as const).map((d) => <ChoicePill key={d} label={d} on={dept === d} onPress={() => setDept(d)} />)}
        </View>
      ) : null}
      {drop && dept === "All" ? <Section name={`Only ${drop.limitedCount} made`}><Panel>{row(drop)}</Panel></Section> : null}
      {groups.length ? groups.map(({ d, items }) => <Section key={d} name={d === "Mods" ? "Fitted at the studio" : d}><Panel>{items.map(row)}</Panel></Section>) : <T tone="secondary">Nothing here right now.</T>}
      {seen.length && dept === "All" ? <Section name="Seen before" side={<LinkAction label="Clear" onPress={clearViewed} />}><Panel>{seen.slice(0, 3).map(row)}</Panel></Section> : null}
      <Section name="How it works">
        <Facts rows={[
          { label: "Collect", value: "Free, pay at the studio" },
          { label: "Delivery", value: cat.deliveryPaise === null ? "Not right now" : `${cat.deliveryPaise ? rupees(cat.deliveryPaise) : "Free"} in Ahmedabad` },
          { label: "Gift", value: "Wrapped free, with your note" },
          { label: "Exchange", value: "7 days, unused and packed" },
          { label: "Faulty or wrong item", value: "Full refund" },
        ]} />
        <T role="caption" tone="secondary">Fitted parts, opened scents and car care cannot be exchanged.</T>
      </Section>
      {orders}
    </Screen>
  );
}
