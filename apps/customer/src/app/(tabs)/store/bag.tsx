// Bag (phase 5 design): what you are buying, priced from the latest store prices.
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useExperienceTheme } from "@autodeck/ui/native";
import { getStoreCatalogue, type StoreCatalogueView } from "../../../lib/store-service";
import { bagRows, bagTotals, setBagQuantity, updateBag, useBag } from "../../../lib/store-bag";
import { Stepper } from "../../../ui/store-bits";
import { Button, LinkAction, Loading, Notice, PageHeader, Pane, Screen, T, rupees } from "../../../ui/kit";

export default function BagScreen() {
  const router = useRouter();
  const bag = useBag();
  const { colors } = useExperienceTheme();
  const [cat, setCat] = useState<StoreCatalogueView | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(useCallback(() => {
    let alive = true;
    getStoreCatalogue().then((c) => { if (alive) setCat(c); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []));

  const header = <PageHeader title="Bag" />;
  if (!bag.length) {
    return (
      <Screen appBar="Bag" header={header}>
        <Notice title="Your bag is empty" body="Scents, tees and mods from the studio." action={<Button kind="quiet" label="Go to the store" onPress={() => router.navigate("/(tabs)/store")} />} />
      </Screen>
    );
  }
  if (failed && !cat) return <Screen appBar="Bag" header={header}><Notice title="Prices could not load" body="Check your connection and open your bag again." /></Screen>;
  if (!cat) return <Loading />;

  const rows = bagRows(bag, cat.open ? cat.products : []);
  const totals = bagTotals(rows.filter((r) => !r.soldOut), "collect", null);
  const blocked = rows.some((r) => r.soldOut);

  return (
    <Screen appBar="Bag" header={header}>
      <Pane pad="gap">
        {rows.map((r, i) => (
          <View key={`${r.line.productId}:${r.line.variantId}`} style={{ gap: 8, paddingVertical: 10, borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderColor: colors.borderSubtle }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T role="bodyStrong">{r.item?.name ?? "Item no longer in the store"}</T>
                <T role="caption" tone="secondary">{[r.variantLabel, r.item?.fittedAtStudio ? "fitted at the studio" : null, r.soldOut ? "sold out" : null].filter(Boolean).join(" · ")}</T>
              </View>
              <T role="body">{r.soldOut ? "" : rupees(r.linePaise)}</T>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              {r.soldOut ? <View /> : <Stepper value={r.line.quantity} min={1} onChange={(n) => updateBag((b) => setBagQuantity(b, r.line.productId, r.line.variantId, n))} label={r.item?.name ?? "item"} />}
              <LinkAction label="Remove" onPress={() => updateBag((b) => setBagQuantity(b, r.line.productId, r.line.variantId, 0))} />
            </View>
          </View>
        ))}
      </Pane>
      {totals.needsFitting ? <T role="caption" tone="secondary">Mods are fitted at the studio. You pick the day at checkout.</T> : null}
      {blocked ? <T role="caption" tone="secondary">Remove sold-out items to continue.</T> : null}
      {!cat.open ? <Notice title="The store is closed right now" body="Your bag stays here until it opens." /> : null}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <T role="bodyStrong">{`Items (${totals.count})`}</T>
        <T role="heading">{rupees(totals.itemsPaise)}</T>
      </View>
      <Button label="Checkout" disabled={blocked || !cat.open || !totals.count} style={{ alignSelf: "stretch" }} onPress={() => router.push("/(tabs)/store/checkout")} />
    </Screen>
  );
}
