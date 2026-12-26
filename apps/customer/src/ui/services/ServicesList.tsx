// "Every film", "Every coating": the full list behind an area, lowest price first, one product on one line.
import { useMemo, useState } from "react";
import { levelOfService, sameBrand, serviceBrand, type Service } from "@autodeck/core";
import { asksForPrice, byPrice, kindOf, kindWords, makerYears, ofKinds, oneFact, rowFact, plainName, productName, type ServiceListView } from "../../lib/services-area";
import { Panel, PanelRow, Section } from "../floor";
import { Chips, ProductMark } from "./service-pieces";
import type { ServicesPageProps } from "./ServicesArea";

/** Work on film that is already there, and products with no price in the app: the studio answers. */
export interface AskRow { key: string; title: string; sub: string | null; onPress: () => void }

export function ServicesList({ p, list, brand, asks }: { p: ServicesPageProps; list: ServiceListView; brand?: string | undefined; asks: AskRow[] }) {
  const all = useMemo(() => byPrice(ofKinds(p.all, list.kinds)), [p.all, list]);
  const name = (s: Service) => serviceBrand(s) ?? (levelOfService(s) ? "Other" : "AutoDeck");
  const brands = [...new Set(all.map(name))];
  // A brand opened from Protect shows only its own products: no second row of brands to choose from.
  const only = brand ? brands.find((b) => sameBrand(b, brand)) : undefined;
  const [chosen, setChosen] = useState(only ?? "All");
  const shown = chosen === "All" ? all : all.filter((s) => name(s) === chosen);
  return <>
    {brands.length > 1 && !only ? <Chips label="Brand" options={["All", ...brands]} value={chosen} onChange={setChosen} /> : null}
    <Panel testID="services-list">{shown.map((s) => {
      const own = name(s) !== "AutoDeck", title = own ? productName(s) : plainName(s);
      return <PanelRow key={s.id} mark={<ProductMark id={s.id} object={kindWords(kindOf(s)).object} />} title={title} sub={own ? (only ? oneFact(s) : makerYears(s) ? rowFact(s, name(s)) : name(s)) : oneFact(s)} {...(asksForPrice(s) ? { word: "Ask" } : { value: p.price(s) })} onPress={() => p.onOpen(s)} />;
    })}</Panel>
    {asks.length ? <Section name="Ask the studio"><Panel>{asks.map((a) => <PanelRow key={a.key} title={a.title} sub={a.sub} word="Ask" onPress={a.onPress} />)}</Panel></Section> : null}
  </>;
}
