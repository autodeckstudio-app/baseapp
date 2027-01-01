// My cars (Customer design, Dec 2026): one car at a time, in the studio, then its story, how it is doing and its papers.
// Presentational only: the screen passes every value from its live reads.
import type { Vehicle } from "@autodeck/core";
import type { CarLook } from "@autodeck/core";
import type { ReactNode } from "react";
import { CarLine } from "./CarLine";
import { CareMeters } from "./CareMeters";
import { EWarrantyCard } from "./EWarrantyCard";
import { useWorldCar, type CarCut } from "./car-cut";
import { useWorld } from "./use-world";
import { Panel, PanelRow, Section } from "./floor";
import { Scene, StageWords, type StageAction } from "./stage";
import type { CareRing } from "../lib/home-care";
import type { EWarrantyCard as Card } from "../lib/protection-plan";
import type { LinePoint } from "../lib/car-line";
import type { PaperRow } from "../lib/my-cars";

/** "White, SUV, 2023" from the saved car, or null when nothing is known. */
export function carSub(v: Pick<Vehicle, "color" | "category" | "year">): string | null {
  const cat = v.category ? (v.category === "suv" ? "SUV" : v.category.charAt(0).toUpperCase() + v.category.slice(1)) : null;
  return [v.color, cat, v.year ? String(v.year) : null].filter(Boolean).join(", ") || null;
}

export function MyCarsScene({ look, cut, name, plate, main, other, gutter, bar, onSide }: { onSide?: ((step: 1 | -1) => void) | undefined; look: CarLook; /** A real photo of it, see carCut. */ cut?: CarCut | null; name: string; plate: string; main: StageAction; other: StageAction; gutter: number; bar: ReactNode }) {
  useWorld({ spot: "cars", park: "stage", dim: 0 });
  useWorldCar(look, cut);
  return <Scene testID="my-car" kind="show" gutter={gutter} bar={bar} onSide={onSide}>
    <StageWords title={name} sub={plate} main={main} other={other} />
  </Scene>;
}

export function MyCarsView(p: { /** Name and plate, printed on the card. */ car: string; card: Card | null; sub: string | null; line: LinePoint[]; care: CareRing[]; papers: PaperRow[]; visits: number; gutter: number; onFirst: () => void; onCare: (key: CareRing["key"]) => void; onTab: (tab: "overview" | "protection" | "papers" | "history") => void }) {
  return <>
    {p.line.length ? <CarLine points={p.line} gutter={p.gutter} /> : <Panel><PanelRow object="wash" title="Its story starts here" sub="Every visit is kept on this page" word="Book" onPress={p.onFirst} /></Panel>}
    <CareMeters testID="my-car-care" care={p.care} onPress={p.onCare} />
    {p.card ? <Section name="Its warranty" testID="my-car-warranty"><EWarrantyCard card={p.card} car={p.car} /></Section> : null}
    <Section name="Its papers" testID="my-car-papers">
      <Panel>
        {p.papers.map((r) => <PanelRow key={r.key} object="document" title={r.title} sub={r.sub} word={r.late ? "Renew" : "Open"} tone={r.late ? "danger" : undefined} onPress={() => p.onTab("papers")} />)}
        {p.papers.length ? null : <PanelRow key="add" object="document" title="Add its papers" sub="RC, insurance and PUC. Only you and the studio see them" word="Add" onPress={() => p.onTab("papers")} />}
        <PanelRow key="cover" object="ceramic" title={p.card ? "All its warranties" : "Warranties"} sub="Film and coatings" word="Open" onPress={() => p.onTab("protection")} />
      </Panel>
    </Section>
    <Panel testID="my-car-more">
      <PanelRow object="bookings" title="Every visit" sub={p.visits ? `${p.visits} visit${p.visits === 1 ? "" : "s"} so far` : "None yet"} word="Open" onPress={() => p.onTab("history")} />
      <PanelRow object="garage" title="Car details" sub={p.sub} word="Open" onPress={() => p.onTab("overview")} />
    </Panel>
  </>;
}
