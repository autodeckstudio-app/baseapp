// One box for services, store items and the app's own pages.
import { memo, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import type { Service } from "@autodeck/core";
import { getServiceCatalogue } from "../../lib/catalogue-service";
import { STORE_RELEASE_ENABLED } from "../../lib/release-gates";
import { getStoreCatalogue, type StoreItemView } from "../../lib/store-service";
import { APP_PAGES, forgivingSearch, type SearchItem } from "../../lib/app-search";
import { kindOf, kindWords } from "../../lib/services-area";
import type { FloatingObjectName } from "../../ui/FloatingObject";
import { SearchBar } from "../../ui/SearchBar";
import { Panel, PanelRow, Section } from "../../ui/floor";
import { SHELF_OBJECT } from "../../ui/store-bits";
import { Screen, T, rupees } from "../../ui/kit";

const KIND_TITLE = { service: "Services", store: "Store", page: "In the app" } as const;
const PAGE_OBJECT: Record<string, FloatingObjectName> = { bookings: "bookings", quotes: "document", club: "club", gifts: "gift", store: "gift", "store-orders": "bookings", cars: "garage", garage: "tools", messages: "bell", help: "tools", settings: "bell", studio: "garage" };
/** Before anything is typed: the pages people come here for. */
const START = ["bookings", "quotes", "club", "help"];

export function searchIndex(services: Service[], store: StoreItemView[]): SearchItem[] {
  return [
    ...services.filter((s) => s.active !== false).map((s): SearchItem => ({ kind: "service", id: s.id, title: s.name, detail: s.category ? s.category.charAt(0).toUpperCase() + s.category.slice(1) : "", words: `${s.category} ${s.description ?? ""}`, href: `/(tabs)/catalogue/${s.id}` })),
    ...(STORE_RELEASE_ENABLED ? store : []).map((p): SearchItem => ({ kind: "store", id: p.id, title: p.name, detail: `${p.department}, ${rupees(p.pricePaise)}`, words: `${p.department} ${p.blurb}`, href: `/(tabs)/store/${p.id}` })),
    ...APP_PAGES.filter((p) => STORE_RELEASE_ENABLED || (p.id !== "store" && p.id !== "store-orders")),
  ];
}

/** A row that stays in the list is not drawn again while the next letter is typed. */
const FoundRow = memo(function Found({ item, object }: { item: SearchItem; object: FloatingObjectName }) {
  const router = useRouter();
  return <PanelRow object={object} title={item.title} sub={item.detail || null} word={item.kind === "page" ? "Open" : "See"} onPress={() => router.push(item.href as never)} />;
});

const ResultList = memo(function Results({ q, services, store }: { q: string; services: Service[]; store: StoreItemView[] }) {
  const index = useMemo(() => searchIndex(services, store), [services, store]);
  const { results, showing } = useMemo(() => forgivingSearch(index, q), [index, q]);
  const objectOf = (r: SearchItem): FloatingObjectName => {
    if (r.kind === "page") return PAGE_OBJECT[r.id] ?? "services";
    if (r.kind === "store") { const item = store.find((x) => x.id === r.id); return item ? SHELF_OBJECT[item.department] : "gift"; }
    const service = services.find((x) => x.id === r.id);
    return service ? kindWords(kindOf(service)).object : "services";
  };
  const groups = (["service", "store", "page"] as const).map((k) => ({ k, items: results.filter((r) => r.kind === k) })).filter((g) => g.items.length);
  return <>
    {q.trim().length >= 2 && !results.length ? <T tone="secondary">{`Nothing found for "${q.trim()}". Try another word.`}</T> : null}
    {showing ? <T tone="secondary">{`Showing results for ${showing}`}</T> : null}
    {groups.map(({ k, items }) => (
      <Section key={k} name={KIND_TITLE[k]}>
        <Panel>{items.map((r) => <FoundRow key={`${r.kind}:${r.id}`} item={r} object={objectOf(r)} />)}</Panel>
      </Section>
    ))}
    {!results.length ? <Section name="Or go to">
      <Panel>{START.map((id) => APP_PAGES.find((p) => p.id === id)).map((p) => p ? <FoundRow key={p.id} item={p} object={PAGE_OBJECT[p.id] ?? "services"} /> : null)}</Panel>
    </Section> : null}
  </>;
});

export default function SearchScreen() {
  const router = useRouter();
  const [q, setQ] = useState("");
  // The letter shows at once; the list follows when the phone has a moment.
  const words = useDeferredValue(q);
  const [services, setServices] = useState<Service[]>([]);
  const [store, setStore] = useState<StoreItemView[]>([]);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let alive = true;
    getServiceCatalogue().then((s) => { if (alive) setServices(s); }, () => { if (alive) setOffline(true); });
    if (STORE_RELEASE_ENABLED) getStoreCatalogue().then((c) => { if (alive && c.open) setStore(c.products); }, () => undefined);
    return () => { alive = false; };
  }, []);

  return (
    <Screen header={<SearchBar label="What do you need?" value={q} onChange={setQ} onClose={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))} placeholder={STORE_RELEASE_ENABLED ? "Try ceramic, wash, scent or bill" : "Try ceramic, wash or bill"} />}>
      {offline ? <T role="caption" tone="secondary">Services could not load. Showing app pages only.</T> : null}
      <ResultList q={words} services={services} store={store} />
    </Screen>
  );
}
