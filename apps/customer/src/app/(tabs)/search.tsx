import { ObjectHeader } from "../../ui/PageScene";
import { ExploreNext } from "../../ui/ExploreNext";
// Search (phase 6 design): services, store items and app pages from one box.
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import type { Service } from "@autodeck/core";
import { getServiceCatalogue } from "../../lib/catalogue-service";
import { STORE_RELEASE_ENABLED } from "../../lib/release-gates";
import { getStoreCatalogue, type StoreItemView } from "../../lib/store-service";
import { APP_PAGES, forgivingSearch, type SearchItem } from "../../lib/app-search";
import { Field, Pane, Row, Screen, T, rupees, SectionTitle } from "../../ui/kit";

const KIND_TITLE = { service: "Services", store: "Store", page: "In the app" } as const;

export function searchIndex(services: Service[], store: StoreItemView[]): SearchItem[] {
  return [
    ...services.filter((s) => s.active !== false).map((s): SearchItem => ({ kind: "service", id: s.id, title: s.name, detail: s.category ? s.category.charAt(0).toUpperCase() + s.category.slice(1) : "", words: `${s.category} ${s.description ?? ""}`, href: `/(tabs)/catalogue/${s.id}` })),
    ...(STORE_RELEASE_ENABLED ? store : []).map((p): SearchItem => ({ kind: "store", id: p.id, title: p.name, detail: `${p.department}, ${rupees(p.pricePaise)}`, words: `${p.department} ${p.blurb}`, href: `/(tabs)/store/${p.id}` })),
    ...APP_PAGES.filter((p) => STORE_RELEASE_ENABLED || (p.id !== "store" && p.id !== "store-orders")),
  ];
}

export default function SearchScreen() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [services, setServices] = useState<Service[]>([]);
  const [store, setStore] = useState<StoreItemView[]>([]);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let alive = true;
    getServiceCatalogue().then((s) => { if (alive) setServices(s); }, () => { if (alive) setOffline(true); });
    if (STORE_RELEASE_ENABLED) getStoreCatalogue().then((c) => { if (alive && c.open) setStore(c.products); }, () => undefined);
    return () => { alive = false; };
  }, []);

  const index = useMemo(() => searchIndex(services, store), [services, store]);
  const { results, showing } = useMemo(() => forgivingSearch(index, q), [index, q]);
  const groups = (["service", "store", "page"] as const).map((k) => ({ k, items: results.filter((r) => r.kind === k) })).filter((g) => g.items.length);

  return (
    <Screen appBar="Search" header={<ObjectHeader object="services" title="Find anything" />}>
      <Field label="Search" value={q} onChangeText={setQ} maxLength={60} autoCapitalize="none" placeholder={STORE_RELEASE_ENABLED ? "Try ceramic, wash, scent or bill" : "Try ceramic, wash or bill"} />
      {q.trim().length < 2 ? <ExploreNext title="Or go to" to={["services", "bookings", "garage", "club", "gifts", "cars"]} /> : null}
      {offline ? <T role="caption" tone="tertiary">Services could not load. Showing app pages only.</T> : null}
      {q.trim().length >= 2 && !results.length ? <T tone="secondary">{`Nothing found for "${q.trim()}". Try another word, or ask the studio under Help.`}</T> : null}
      {showing ? <T tone="secondary">{`Showing results for ${showing}`}</T> : null}
      {groups.map(({ k, items }) => (
        <View key={k} style={{ gap: 12 }}>
          <SectionTitle>{KIND_TITLE[k]}</SectionTitle>
          <Pane pad="gap">
            {items.map((r, i) => <Row key={`${r.kind}:${r.id}`} title={r.title} detail={r.detail} last={i === items.length - 1} onPress={() => router.push(r.href as never)} />)}
          </Pane>
        </View>
      ))}
    </Screen>
  );
}
