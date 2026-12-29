// One service: the result first, then what you get, who it is for, what fits next to it, how the visit goes, and one
// button. Everything longer waits behind a word. The bay time of a service is never shown (owner, 12 Nov).
import { useState } from "react";
import { View } from "react-native";
import { SERVICE_GUIDES, goesWith, levelOfService, sameBrand, serviceBrand, paintOfLook, pricedByRequest, serviceKind, visitAfterCare, visitClash, visitQuestions, type CarLook, type Service, type Supply } from "@autodeck/core";
import type { VisitCart } from "../../hooks/useVisitCart";
import type { VisitPrice } from "../../hooks/useVisitPrice";
import { visitTips } from "../../lib/after-visit";
import type { ServiceReviews } from "../../lib/review-service";
import { needsFreeCheck } from "../../lib/service-cart";
import { serviceManufacturerFacts } from "../../lib/service-manufacturer-facts";
import { presentationCare, presentationScope } from "../../lib/service-presentation";
import { servicePlacement, type ServicesPath } from "../../lib/services-navigation";
import { AREAS, areaOf, asksForPrice, fitsOf, kindPath, headlineOf, kindWords, makerYears, monthlyLine, ofKinds, plainName, productName, protectsPaint, visitSteps } from "../../lib/services-area";
import { rupees, Screen } from "../kit";
import { Panel, PanelRow, Section } from "../floor";
import { ServiceReviewsRail } from "../service-detail-sections";
import { keramikSpecRows, keramikSpecs } from "../../lib/keramik-specs";
import { PaintDemo } from "./PaintDemo";
import { Dock, DOCK_ROOM, type DockAction } from "../Dock";
import { ExtraRow, FitBoxes, Folds, SayLine, Ticks, VisitSteps, WorkScene } from "./service-pieces";

export interface ServiceViewProps {
  service: Service;
  menu: readonly Service[];
  cart: VisitCart;
  /** The server's price for this service, or for the whole visit once this service is in it. */
  visit: VisitPrice;
  /** The price for this car in paise when it is already known. */
  amount: number | null;
  /** We have the product, we order it, or null when the studio does not count it. */
  supply: Supply | null;
  /** The price on the menu, shown while the server confirms and to guests. */
  menuPrice: string | null;
  price: (s: Service) => string | null;
  guest: boolean;
  /** The customer's own car, see carLook. */
  look: CarLook;
  waiting?: boolean;
  car: { model: string; sized: boolean; colour: string | null } | null;
  reviews: ServiceReviews | null;
  /** Set only when the way back is not the last page. */
  onBack?: (() => void) | undefined;
  onOpen: (s: Service) => void;
  onPath: (p: ServicesPath) => void;
  onBook: (ids: readonly string[]) => void;
  onVisit: (ids: readonly string[]) => void;
  onAsk: () => void;
  onAskStudio: () => void;
  onCall: () => void;
  onSignIn: () => void;
  onCar: () => void;
  /** The next or the last car, when there are several. */
  onSide?: ((step: 1 | -1) => void) | undefined;
  onReview: () => void;
}

/** The three facts that matter, then the rest behind "Everything included". One extra fact is shown, never hidden alone. */
function included(s: Service): { top: string[]; rest: string[] } {
  const years = makerYears(s), all = presentationScope(s).included.map((x) => x.trim().replace(/\.$/, "")).filter(Boolean);
  const facts = years ? all.filter((x) => !/warranty/i.test(x)) : all, room = years ? 2 : all.length === 4 ? 4 : 3;
  // Short lines first: they say it in one glance, the long ones wait behind "Everything included".
  const rank = (x: string) => (/legal/i.test(x) ? 0 : x.length > 40 ? 2 : 1);
  const lead = [...facts].sort((a, b) => rank(a) - rank(b));
  const top = [...lead.slice(0, room), ...(years ? [`${years}-year maker\u2019s warranty`] : [])];
  return { top: top.length ? top : [kindWords(serviceKind(s)).why].filter(Boolean), rest: facts.length > room ? facts : [] };
}

/** What the one black button does. */
export function serviceDock(p: ServiceViewProps): { price: string | null; sub: string | null; main: DockAction; other: DockAction | null } {
  const { service: s, cart } = p, inVisit = cart.has(s.id), others = cart.ids.filter((id) => id !== s.id).length;
  const mode = s.customerMenu?.bookingMode, check = needsFreeCheck(s);
  if (mode === "walk_in") return { price: "Free", sub: "Walk in when we are open", main: { label: "Ask the studio", onPress: p.onAskStudio }, other: null };
  if (mode) return { price: p.menuPrice, sub: "We confirm the time with you", main: { label: "Ask the studio", onPress: p.onAskStudio }, other: null };
  if (asksForPrice(s) && !check) {
    const request = pricedByRequest(s);
    if (p.guest && !request) return { price: null, sub: "We see the car, then you get a price", main: { label: "Call the studio", onPress: p.onCall }, other: null };
    return { price: s.priceOnRequest ? null : p.menuPrice, sub: "Price first, then work", main: { label: request ? "Ask for a price" : "Ask the studio", onPress: request ? p.onAsk : p.onAskStudio }, other: null };
  }
  if (p.guest) return { price: check ? "Free check" : p.menuPrice, sub: check ? "You see the price before any work" : "Sign in for your car\u2019s price", main: { label: "Sign in to book", onPress: p.onSignIn }, other: null };
  if (!check && !(p.car?.sized ?? false)) return { price: p.menuPrice, sub: p.car ? "This price depends on the size of your car" : "Add your car to see its price", main: { label: p.car ? "Set car size" : "Add your car", onPress: p.onCar }, other: null };
  if (others && !inVisit) return { price: check ? "Free check" : p.menuPrice, sub: `${others} ${others === 1 ? "service" : "services"} already in your visit`, main: { label: "Add to visit", onPress: () => cart.toggle(s) }, other: null };
  const checks = cart.state.checks.length > 0, count = cart.ids.length;
  const leave: DockAction | null = cart.can(s) ? { label: inVisit ? "Remove" : "Add", onPress: () => cart.toggle(s) } : null;
  if (check || (inVisit && checks)) return { price: check && !others ? "Free check" : p.visit.total === null ? null : rupees(p.visit.total), sub: others ? "Repair priced after a free check" : "You see the price before any work", main: { label: "Choose a day", onPress: () => p.onVisit(inVisit ? cart.ids : [s.id]), disabled: p.visit.loading }, other: leave };
  if (p.visit.failed) return { price: null, sub: "The price did not load", main: { label: "Try again", onPress: p.visit.retry }, other: null };
  const total = p.visit.total, month = monthlyLine(s, total ?? (count ? null : p.amount));
  return {
    price: total === null ? p.menuPrice : rupees(total),
    sub: count > 1 && inVisit ? `${count} services, one visit` : month ? month.replace(/^a/, "A") : p.car ? `For your ${p.car.model}` : null,
    main: { label: p.supply === "order" ? "Order it" : "Pick a time", onPress: () => (inVisit && cart.state.scopeIssue ? p.onReview() : p.onBook(inVisit ? cart.ids : [s.id])), disabled: total === null },
    other: leave,
  };
}

export function ServiceView(p: ServiceViewProps) {
  const { service: s, cart, menu } = p, kind = serviceKind(s), words = kindWords(kind);
  const name = plainName(s), product = productName(s), own = !!s.brand && product !== name;
  const what = included(s), fits = fitsOf(s), dock = serviceDock(p);
  // While a new total is on its way the last one stays up (its button is off), so the price goes straight from old to new.
  const [last, setLast] = useState<{ id: string; price: string | null }>({ id: s.id, price: null });
  if (!p.visit.loading && (last.id !== s.id || last.price !== dock.price)) setLast({ id: s.id, price: dock.price });
  const price = p.visit.loading && last.id === s.id && last.price ? last.price : dock.price;
  const extras = cart.can(s) ? goesWith([s], menu.filter((x) => x.id !== s.id && cart.can(x) && !needsFreeCheck(x)), visitClash) : [];
  const same = ofKinds(menu, [kind]).filter((x) => x.id !== s.id);
  const level = levelOfService(s), brand = serviceBrand(s), family = level && brand ? same.filter((x) => sameBrand(serviceBrand(x), brand)) : [];
  const facts = visitQuestions([s], { colour: p.car?.colour ?? null });
  const guide = SERVICE_GUIDES[servicePlacement(s)?.home as keyof typeof SERVICE_GUIDES];
  // The area's general advice talks about window film; wraps and accessories only take what is about them.
  const tint = (x: string) => /window/i.test(x), about = (x: string) => (areaOf(s) === "modifications" ? tint(x) === (kind === "tint") || !tint(x) && kind !== "tint" : true);
  const care = [...visitAfterCare([s]), ...visitTips([s])];
  const specs = keramikSpecs(s.id), sourced = serviceManufacturerFacts(s), demo = protectsPaint(kind);
  const extra = (x: Service) => { if (!cart.has(x.id) && !cart.has(s.id) && !cart.toggle(s)) return; cart.toggle(x); };
  const swap = cart.swap;
  return <Screen bottomClearance={DOCK_ROOM} onBack={p.onBack} scene={({ bar, gutter }) => <WorkScene testID="service-scene" picture={words.picture} look={p.look} waiting={!!p.waiting} title={headlineOf(s)} sub={own ? `${name}, ${s.brand} ${product}` : level && brand ? `${name}, ${brand} ${level.name}` : name} gutter={gutter} bar={bar} onSide={p.onSide} />}
    dock={<Dock testID="service-dock" price={price} sub={dock.sub} main={dock.main} other={dock.other} note={cart.note ? <SayLine text={swap ? `${cart.note} ${p.price(swap.better) ?? ""}`.trim() : cart.note} onClose={cart.hush} action={swap ? { label: "Swap", onPress: cart.takeSwap } : null} /> : null} />}>
    <Section name="What you get"><Ticks items={what.top} /></Section>
    {p.supply ? <Panel testID="service-supply"><PanelRow object="layers" title={p.supply === "stock" ? "In stock" : "We order this for your car"} sub={p.supply === "stock" ? "Ready for your car" : "You pick a time once it is here"} /></Panel> : null}
    <FitBoxes yes={fits.yes} no={fits.no} />
    {facts.length ? <Section name="Check this first"><Panel>{facts.map((q) => <PanelRow key={q.text} title={q.text} />)}</Panel></Section> : null}
    {extras.length ? <Section name="While it is here" testID="service-extras"><Panel>{extras.map((x) => <ExtraRow key={x.service.id} object={kindWords(serviceKind(x.service)).object} title={plainName(x.service)} sub={x.why} price={p.price(x.service)} on={cart.has(x.service.id)} onPress={() => extra(x.service)} />)}</Panel></Section> : null}
    <Section name="Your visit"><VisitSteps steps={visitSteps(s)} /></Section>
    {demo ? <Section name="See what protection does"><PaintDemo paint={paintOfLook(p.look)} only={demo === "film" ? "stones" : "water"} /></Section> : null}
    {p.reviews && p.reviews.count > 0 ? <ServiceReviewsRail reviews={p.reviews} /> : null}
    <Section name="More about it"><View style={{ gap: 9 }}>
      <Folds testID="service-more" key={s.id} items={[
        { title: "Everything included", lines: what.rest },
        { title: "Good to know", lines: [...presentationCare(s), s.customerMenu?.priceCondition ?? "", s.warrantyLabel ? `${s.warrantyLabel}. Warranty is the maker\u2019s. We confirm cover with you before booking.` : "", s.priceEstimate ? "Estimated price. We confirm the final amount before work starts." : ""].filter(Boolean) },
        { title: "Looking after it", lines: care },
        { title: "From the maker", lines: specs ? keramikSpecRows.filter((r) => specs[r.key]).map((r) => `${r.label}: ${specs[r.key]}`) : sourced ? [...sourced.rows.map((r) => `${r.label}: ${r.value}`), `Source: ${new URL(sourced.source).hostname.replace(/^www\./, "")}`] : [] },
        ...(guide?.questions ?? []).filter((q) => about(q.ask) && !/cost|book/i.test(q.ask)).map((q) => ({ title: q.ask, lines: [q.answer] })),
      ]} />
      <Panel>
        {family.length ? <PanelRow object={words.object} title={`More from ${brand}`} word="Compare" onPress={() => p.onPath({ ...kindPath(kind), brand: brand! })} /> : null}
        {same.length > family.length ? <PanelRow object={words.object} title={level ? `Other ${level.name === "Ceramic" ? "ceramic" : level.name} brands` : `Other choices in ${AREAS.find((a) => a.key === areaOf(s))!.name}`} word="Compare" onPress={() => p.onPath(kindPath(kind))} /> : null}
        <PanelRow object="document" title="Still unsure?" sub="Ask us, no booking needed" word="Ask" onPress={p.onAskStudio} />
      </Panel>
    </View></Section>
  </Screen>;
}
