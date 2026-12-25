// The Services tab: a real car in the customer's colour, five areas on the scene's edge, one clear pick in each and
// the next choices under it. Products, brands and every other price are one tap further, never on this page.
import { useState } from "react";
import { View } from "react-native";
import { PROTECTION_ASKS, paintOfLook, type CarLook, type CarPaint, type Service } from "@autodeck/core";
import { inPaint } from "../../lib/car-shots";
import { AREAS, GUIDE, LEVELS, areaOf, asksForPrice, byPrice, guideResult, kindOf, kindPath, kindRows, kindWords, monthlyLine, ofKinds, oneFact, pickFor, plainName, productName, rowFact, type AreaKey, type AreaPick, type AreaView, type GuideAnswer, type KindRow, type Level } from "../../lib/services-area";
import { needsFreeCheck } from "../../lib/service-cart";
import type { ServicesPath } from "../../lib/services-navigation";
import { TabPills } from "../TabPills";
import { Panel, PanelRow, Section, type Material } from "../floor";
import { PaintDemo } from "./PaintDemo";
import { AreaTabs, PaintDots, PickCard, ProductMark, WorkScene } from "./service-pieces";
import type { ReactNode } from "react";

export interface ServicesPageProps {
  all: readonly Service[];
  /** The price as shown to this customer, or null while it loads. */
  price: (s: Service) => string | null;
  /** The same price in paise, only when it is known. */
  amount: (s: Service) => number | null;
  onOpen: (s: Service) => void;
  onAsk: (s: Service) => void;
  onPath: (p: ServicesPath) => void;
}

const priceWord = (p: ServicesPageProps, s: Service) => (needsFreeCheck(s) ? { value: "Free check" } : asksForPrice(s) ? { word: "Ask" } : { value: p.price(s) });

/** The scene on top: the customer's own car, in its own colour or the one being tried on. */
export function ServicesAreaScene({ view, look, tried, gutter, bar, onArea, onTry }: { view: AreaView; look: CarLook; tried: CarPaint | null; gutter: number; bar: ReactNode; onArea: (a: AreaKey) => void; onTry: (p: CarPaint) => void }) {
  const area = AREAS.find((a) => a.key === view.area)!, level = area.key === "protect" ? LEVELS.find((l) => l.key === view.level) : undefined;
  const mods = area.key === "modifications", shown = mods && tried ? inPaint(look, tried) : look;
  return <WorkScene testID="services-scene" picture={level?.picture ?? area.picture} look={shown} title={level?.headline ?? area.headline} gutter={gutter} bar={bar}>
    {mods ? <PaintDots value={tried ?? paintOfLook(look)} onChange={onTry} /> : null}
    <AreaTabs areas={AREAS} value={view.area} onChange={onArea} />
  </WorkScene>;
}

function Pick({ p, pick, material, forCar }: { p: ServicesPageProps; pick: AreaPick; material: Material; forCar: string }) {
  const s = pick.best, w = kindWords(kindOf(s)), ask = asksForPrice(s);
  return <PickCard testID="services-pick" material={material} object={w.object} kicker={`Our pick${forCar}`} name={plainName(s)} line={oneFact(s)} price={ask ? null : p.price(s)} note={ask ? "Price first, then work" : monthlyLine(s, p.amount(s))} action={ask ? "Ask for a price" : "See it"} onPress={() => (ask ? p.onAsk(s) : p.onOpen(s))} />;
}
/** The two other choices, and everything behind them. */
function Others({ p, pick, all }: { p: ServicesPageProps; pick: AreaPick; all?: { title: string; path: ServicesPath } | undefined }) {
  // The same kind of work as the pick is told apart by its product, not by the same words again.
  const name = (s: Service) => (plainName(s) === plainName(pick.best) ? `${s.brand ?? ""} ${productName(s)}`.trim() : plainName(s));
  const row = (s: Service | null, word: string) => (s ? <PanelRow key={s.id} title={name(s)} sub={rowFact(s, word)} value={p.price(s)} label={`${name(s)}, ${word.toLowerCase()}, ${p.price(s) ?? "price loading"}`} onPress={() => p.onOpen(s)} /> : null);
  return <Panel testID="services-others">
    {row(pick.less, "Costs less")}
    {row(pick.more, pick.moreWord)}
    {all ? <PanelRow title={all.title} word="See all" onPress={() => p.onPath(all.path)} /> : null}
  </Panel>;
}
/** One row for each other kind of work: straight to the service when there is one, else to its list. */
function Kinds({ p, rows, name }: { p: ServicesPageProps; rows: KindRow[]; name: string }) {
  if (!rows.length) return null;
  return <Section name={name}><Panel>{rows.map((r) => {
    const one = r.services[0]!, many = r.services.length > 1;
    const shown = priceWord(p, one), text = shown.value && many && !shown.value.startsWith("From") ? `From ${shown.value}` : shown.value;
    return <PanelRow key={r.kind} object={r.object} title={r.name} sub={r.why} value={text} word={shown.word} onPress={() => (many ? p.onPath(kindPath(r.kind)) : p.onOpen(one))} />;
  })}</Panel></Section>;
}

/** "Not sure?" opens into three quick questions in the same place, then one answer. */
function Guide({ p, onGo }: { p: ServicesPageProps; onGo: (a: AreaKey, l: Level) => void }) {
  const [answers, setAnswers] = useState<GuideAnswer[] | null>(null);
  if (!answers) return <Panel><PanelRow testID="services-guide" object="services" title="Not sure?" sub="Three quick questions" word="Start" onPress={() => setAnswers([])} /></Panel>;
  const result = guideResult(answers), step = GUIDE[answers.length];
  if (!result && step) return <Section name={step.ask} testID="services-guide-step"><Panel>{step.answers.map(([key, text]) => <PanelRow key={key} title={text} word="Choose" label={text} onPress={() => setAnswers([...answers, key])} />)}</Panel></Section>;
  if (!result) return null;
  const list = result.area === "protect" ? ofKinds(p.all, [LEVELS.find((l) => l.key === result.level)!.kind]) : p.all.filter((s) => areaOf(s) === result.area);
  const best = result.area === "repair" ? null : pickFor(result.pick, list)?.best ?? null;
  return <Section name="Our answer" testID="services-guide-answer"><Panel>
    <PanelRow object={best ? kindWords(kindOf(best)).object : "tools"} title={best ? plainName(best) : "A check first"} sub={result.why} value={best ? p.price(best) : null} word={best ? null : "Open"} onPress={() => (best ? p.onOpen(best) : onGo(result.area, result.level))} />
    <PanelRow title="Start again" onPress={() => setAnswers([])} />
  </Panel></Section>;
}

export function ServicesArea({ p, view, car, paint, colour, onLevel, onArea, onClub, onTell }: { p: ServicesPageProps; view: AreaView; car: string | null; paint: CarPaint; colour?: string | null; onLevel: (l: Level) => void; onArea: (a: AreaKey, l?: Level) => void; onClub: () => void; onTell: () => void }) {
  const forCar = car ? ` for your ${car}` : "";
  const here = p.all.filter((s) => areaOf(s) === view.area);
  if (view.area === "protect") {
    // One tab for each of the four, lightest to strongest. The same four questions under each, so a tap compares them.
    const l = LEVELS.find((x) => x.key === view.level)!, list = ofKinds(p.all, [l.kind]), pick = pickFor(l.key, list, colour);
    return <>
      <Section name="Lightest to strongest"><TabPills tabs={LEVELS.map((x) => ({ key: x.key, label: x.name }))} value={l.key} onChange={onLevel} /></Section>
      {pick ? <View style={{ gap: 9 }}><Pick p={p} pick={pick} material={kindWords(l.kind).material} forCar={forCar} />{list.length > 1 ? <Others p={p} pick={pick} all={{ title: l.all, path: kindPath(l.kind) }} /> : null}</View> : null}
      <Section name={`What ${l.name === "Ceramic" ? "ceramic" : l.name} does`} testID="protection-facts"><Panel>{PROTECTION_ASKS.map((ask, i) => <PanelRow key={ask} title={ask} value={l.says[i] ?? null} />)}</Panel></Section>
      {l.key === "pps" ? null : <Section name="See what protection does"><PaintDemo key={l.key} paint={paint} only={l.key === "ppf" ? "stones" : "water"} /></Section>}
      <Kinds p={p} name="Goes well with it" rows={kindRows(p.all, l.more)} />
      <Guide p={p} onGo={onArea} />
    </>;
  }
  if (view.area === "detail") {
    const pick = pickFor("detail", ofKinds(here, ["inside", "full-detail"]));
    return <>
      {pick ? <View style={{ gap: 9 }}><Pick p={p} pick={pick} material="foam" forCar={forCar} /><Others p={p} pick={pick} /></View> : null}
      <Kinds p={p} name="Small jobs, big change" rows={kindRows(here, ["lights", "trim", "tyres"])} />
      <Guide p={p} onGo={onArea} />
    </>;
  }
  if (view.area === "wash") {
    const washes = ofKinds(here, ["wash"]), pick = pickFor("wash", washes);
    const extra = byPrice(here).filter((s) => ![pick?.best.id, pick?.less?.id, pick?.more?.id].includes(s.id));
    return <>
      {pick ? <View style={{ gap: 9 }}><Pick p={p} pick={pick} material="water" forCar={forCar} /><Others p={p} pick={pick} /></View> : null}
      {extra.length ? <Section name="Quick extras"><Panel>{extra.map((s) => <PanelRow key={s.id} object="wash" title={s.name} sub={oneFact(s)} value={p.price(s)} onPress={() => p.onOpen(s)} />)}</Panel></Section> : null}
      <Section name="Wash often?"><Panel>
        <PanelRow object="club" title="AutoDeck Club" sub="Washes on a plan" word="See plans" onPress={onClub} />
        <PanelRow object="ceramic" title="Tired of washing?" sub="A coated car rinses clean" word="See how" onPress={() => onArea("protect", "ceramic")} />
      </Panel></Section>
    </>;
  }
  if (view.area === "repair") {
    const fixed = byPrice(here).filter((s) => !needsFreeCheck(s)), checks = here.filter(needsFreeCheck);
    const rows = (list: Service[]) => list.map((s) => <PanelRow key={s.id} mark={<ProductMark id={s.id} object="tools" />} title={s.name} {...(s.customerMenu?.bookingMode === "walk_in" ? { value: "Free" } : priceWord(p, s))} onPress={() => p.onOpen(s)} />);
    return <>
      <PickCard testID="services-pick" material="steel" object="tools" name="Something feels wrong?" line="Tell us what you notice" price={null} note="Price first, then work" action="Tell us" onPress={onTell} />
      {fixed.length ? <Section name="Quick jobs"><Panel>{rows(fixed)}</Panel></Section> : null}
      {checks.length ? <Section name="We check first, for free"><Panel>{rows(checks)}</Panel></Section> : null}
    </>;
  }
  const films = ofKinds(here, ["colour-film"]), pick = pickFor("modifications", films.length ? films : here), rest = kindRows(here, ["wrap", "tint", "other"]);
  return <>
    {pick ? <View style={{ gap: 9 }}><Pick p={p} pick={pick} material="film" forCar={forCar} />{films.length > 1 ? <Panel><PanelRow title="Every colour film" word="See all" onPress={() => p.onPath(kindPath("colour-film"))} /></Panel> : null}</View> : null}
    <Kinds p={p} name="Other changes" rows={rest} />
  </>;
}
