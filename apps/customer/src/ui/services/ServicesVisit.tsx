// "Your visit": what is in it, one total from the server, and one button to pick the time. Nothing is booked here.
import { Pressable, Text, View } from "react-native";
import type { Service, VehicleCategory } from "@autodeck/core";
import { stayDays, visitQuestions } from "@autodeck/core";
import type { VisitCart } from "../../hooks/useVisitCart";
import { useVisitPrice } from "../../hooks/useVisitPrice";
import { needsFreeCheck } from "../../lib/service-cart";
import { kindOf, kindWords, plainName, productName } from "../../lib/services-area";
import { rupees } from "../kit";
import { Panel, PanelRow, Section } from "../floor";
import { stage } from "@autodeck/ui/tokens";
import { Dock } from "../Dock";
import { ProductMark, SayLine } from "./service-pieces";

/** One service in the visit: tap the name to open it, or take it out. */
function Line({ s, name, sub, value, onOpen, onRemove }: { s: Service | null; name: string; sub: string | null; value: string | null; onOpen?: (() => void) | undefined; onRemove: () => void }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
    <View style={{ flex: 1, minWidth: 0 }}><PanelRow {...(s ? { mark: <ProductMark id={s.id} object={kindWords(kindOf(s)).object} /> } : {})} title={name} sub={sub} value={value} onPress={onOpen} /></View>
    <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${name}`} onPress={onRemove} style={{ minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center" }}><Text style={{ fontSize: 13, fontWeight: "500", color: stage.word }}>Remove</Text></Pressable>
  </View>;
}

export interface VisitPageProps {
  cart: VisitCart;
  guest: boolean;
  car: { name: string; plate: string; category: VehicleCategory | null; colour?: string | undefined } | null;
  moreCars: boolean;
  price: (s: Service) => string | null;
  onOpen: (s: Service) => void;
  onCar: () => void;
  onAddCar: () => void;
  onBook: (ids: readonly string[]) => void;
  onVisit: (ids: readonly string[]) => void;
  onSignIn: () => void;
  onAskStudio: (text: string) => void;
  onMore: () => void;
}

export function useVisitDock(p: VisitPageProps, on: boolean) {
  const { selected, checks, priced, invalidSelection, scopeIssue } = p.cart.state;
  const total = useVisitPrice(priced, p.car?.category ?? null, on && !p.guest && !invalidSelection && !scopeIssue);
  if (!p.cart.ids.length) return null;
  const n = p.cart.ids.length, count = `${n} ${n === 1 ? "service" : "services"}, one visit`, days = stayDays(selected);
  const sub = days ? `Your car stays ${days} days` : count;
  if (invalidSelection) return <Dock testID="visit-dock" price={null} sub="One service is no longer on the menu. Remove it to go on." main={{ label: "Pick a time", onPress: () => undefined, disabled: true }} />;
  if (scopeIssue) return <Dock testID="visit-dock" price={null} sub={scopeIssue} main={{ label: "Ask the studio", onPress: () => p.onAskStudio(selected.map((s) => s.name).join(" + ")) }} />;
  if (p.guest) return <Dock testID="visit-dock" price={null} sub="Your visit stays as it is" main={{ label: "Sign in to book", onPress: p.onSignIn }} />;
  if (!p.car) return <Dock testID="visit-dock" price={null} sub="Add your car to see its price" main={{ label: "Add a car", onPress: p.onAddCar }} />;
  if (!p.car.category) return <Dock testID="visit-dock" price={null} sub="This car has no size saved yet" main={{ label: "Choose your car", onPress: p.onCar }} />;
  if (checks.length) return <Dock testID="visit-dock" price={priced.length ? (total.total === null ? null : rupees(total.total)) : "Free check"} sub={priced.length ? "Repair priced after a free check" : "You see the price before any work"} main={{ label: "Choose a day", onPress: () => p.onVisit(p.cart.ids), disabled: priced.length > 0 && total.total === null }} />;
  if (total.failed) return <Dock testID="visit-dock" price={null} sub="The price did not load" main={{ label: "Try again", onPress: total.retry }} />;
  return <Dock testID="visit-dock" price={total.total === null ? "Checking price" : rupees(total.total)} sub={sub} main={{ label: "Pick a time", onPress: () => p.onBook(p.cart.ids), disabled: total.total === null }} />;
}

export function ServicesVisit(p: VisitPageProps) {
  const { selected } = p.cart.state, byId = new Map(selected.map((s) => [s.id, s]));
  const questions = visitQuestions(selected, { colour: p.car?.colour ?? null });
  if (!p.cart.ids.length) return <Panel><PanelRow object="services" title="Nothing chosen yet" sub="Add services and book them as one visit" word="See services" onPress={p.onMore} /></Panel>;
  return <>
    {p.cart.note ? <SayLine text={p.cart.note} onClose={p.cart.hush} /> : null}
    <Panel testID="visit-lines">{p.cart.ids.map((id) => {
      const s = byId.get(id);
      if (!s) return <Line key={id} s={null} name="No longer on the menu" sub={null} value={null} onRemove={() => p.cart.remove(id)} />;
      const name = plainName(s), product = productName(s);
      return <Line key={id} s={s} name={name} sub={product === name ? null : `${s.brand} ${product}`} value={needsFreeCheck(s) ? "Free check" : p.price(s)} onOpen={() => p.onOpen(s)} onRemove={() => p.cart.remove(id)} />;
    })}</Panel>
    {p.guest ? null : <Section name="Your car"><Panel><PanelRow object="garage" title={p.car?.name ?? "No car yet"} sub={p.car?.plate ?? "Add it once, use it for every visit"} word={p.car ? (p.moreCars ? "Change" : null) : "Add"} onPress={p.car ? (p.moreCars ? p.onCar : undefined) : p.onAddCar} /></Panel></Section>}
    {questions.length ? <Section name="Good to know"><Panel>{questions.map((q) => <PanelRow key={q.text} title={q.text} />)}</Panel></Section> : null}
  </>;
}
