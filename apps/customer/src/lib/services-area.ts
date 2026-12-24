// What the customer sees under Services: five areas, one clear pick in each, and the short words for every kind of work.
// Which kind a service is, and what clashes with what, is the shared rulebook in core. No price is worked out here.
import { serviceKind, stayDays, type Service, type ServiceHomeKey, type ServiceKind } from "@autodeck/core";
import type { FloatingObjectName } from "../ui/FloatingObject";
import type { Material } from "../ui/floor";
import { reviewedQuoteRequired } from "./reviewed-starting-prices";
import { manufacturerWarranty } from "./product-manufacturer-warranty";
import { productDisplayName } from "./product-display-name";
import type { ServicesPath } from "./services-navigation";

export type AreaKey = "protect" | "detail" | "wash" | "repair" | "modifications";
export type Worry = "chips" | "dirt" | "heat";
/** Pictures in public/services: one set per paint, except the cabin. */
export type ScenePicture = "front" | "paint" | "glass" | "wheel" | "cabin";

export const AREAS: ReadonlyArray<{ key: AreaKey; name: string; home: ServiceHomeKey; headline: string; picture: ScenePicture }> = [
  { key: "protect", name: "Protect", home: "paint", headline: "Let the film take the hit", picture: "front" },
  { key: "detail", name: "Detail", home: "detailing", headline: "Like new inside again", picture: "cabin" },
  { key: "wash", name: "Wash", home: "washing", headline: "Clean, the careful way", picture: "wheel" },
  { key: "repair", name: "Repair", home: "garage", headline: "Know before it breaks", picture: "wheel" },
  { key: "modifications", name: "Modifications", home: "modifications", headline: "See it in a new colour", picture: "front" },
];
export const WORRIES: ReadonlyArray<{ key: Worry; name: string; headline: string; picture: ScenePicture; kinds: readonly ServiceKind[]; more: readonly ServiceKind[]; all: string }> = [
  { key: "chips", name: "Stone chips", headline: "Let the film take the hit", picture: "front", kinds: ["film", "sprayed-film"], more: ["film-coating", "underbody"], all: "Every film" },
  { key: "dirt", name: "Dirt", headline: "Easy to clean, for years", picture: "paint", kinds: ["ceramic"], more: ["glass", "wheels", "leather", "fabric", "sealant", "top-up"], all: "Every coating" },
  { key: "heat", name: "Heat", headline: "A cooler cabin", picture: "glass", kinds: ["tint"], more: ["leather", "fabric"], all: "Every sun film" },
];

type Group = "coat" | "film" | "small" | "clean" | "wash" | "fix" | "look";
interface KindWords { area: AreaKey; /** Plain name, before any product name. */ name: string; /** One short reason. */ why: string; headline: string; picture: ScenePicture; object: FloatingObjectName; material: Material; group: Group }
const KIND: Readonly<Record<ServiceKind, KindWords>> = {
  film: { area: "protect", name: "Full-car film", why: "Takes the stone chips", headline: "Let the film take the hit", picture: "front", object: "layers", material: "steel", group: "film" },
  "sprayed-film": { area: "protect", name: "Sprayed film", why: "Follows every curve", headline: "A clear skin, sprayed on", picture: "front", object: "layers", material: "steel", group: "film" },
  ceramic: { area: "protect", name: "Ceramic coating", why: "Dirt rinses off", headline: "Easy to clean, for years", picture: "paint", object: "ceramic", material: "lacquer", group: "coat" },
  "film-coating": { area: "protect", name: "Film coating", why: "Keeps the film clean", headline: "Keep the film clean", picture: "front", object: "ceramic", material: "lacquer", group: "small" },
  sealant: { area: "protect", name: "Paint sealant", why: "Shine for less", headline: "Shine, for less", picture: "paint", object: "ceramic", material: "lacquer", group: "small" },
  "top-up": { area: "protect", name: "Coating top-up", why: "Refreshes the coating you have", headline: "Your coating, refreshed", picture: "paint", object: "ceramic", material: "lacquer", group: "small" },
  glass: { area: "protect", name: "Glass coating", why: "Rain rolls off", headline: "Rain rolls off", picture: "glass", object: "ceramic", material: "water", group: "small" },
  wheels: { area: "protect", name: "Wheel coating", why: "Brake dust rinses off", headline: "Brake dust rinses off", picture: "wheel", object: "ceramic", material: "steel", group: "small" },
  leather: { area: "protect", name: "Leather coating", why: "Spills wipe off", headline: "Spills wipe off", picture: "cabin", object: "surface", material: "foam", group: "small" },
  fabric: { area: "protect", name: "Fabric coating", why: "Resists stains", headline: "Seats that resist stains", picture: "cabin", object: "surface", material: "foam", group: "small" },
  underbody: { area: "protect", name: "Underbody coating", why: "Guards the underside", headline: "Guard what you never see", picture: "wheel", object: "ceramic", material: "steel", group: "small" },
  "full-detail": { area: "detail", name: "Inside & Out Detail", why: "Inside and outside, one visit", headline: "Fresh inside and out", picture: "cabin", object: "surface", material: "foam", group: "clean" },
  inside: { area: "detail", name: "Interior Deep Clean", why: "Seats, belts, vents and dashboard", headline: "Like new inside again", picture: "cabin", object: "surface", material: "foam", group: "clean" },
  lights: { area: "detail", name: "Clear headlights", why: "Brighter at night", headline: "Clear lights again", picture: "front", object: "surface", material: "foam", group: "clean" },
  trim: { area: "detail", name: "Black trim", why: "Faded parts, dark again", headline: "Black trim, black again", picture: "wheel", object: "layers", material: "foam", group: "clean" },
  tyres: { area: "detail", name: "Tyres", why: "Dark, clean tyre sides", headline: "Tyres that look new", picture: "wheel", object: "tools", material: "foam", group: "clean" },
  wash: { area: "wash", name: "Wash", why: "Foam wash and vacuum", headline: "Clean, the careful way", picture: "wheel", object: "wash", material: "water", group: "wash" },
  repair: { area: "repair", name: "Repair", why: "You say yes before any work", headline: "Know before it breaks", picture: "wheel", object: "tools", material: "steel", group: "fix" },
  "colour-film": { area: "modifications", name: "Colour film", why: "New colour, paint protected", headline: "See it in a new colour", picture: "front", object: "layers", material: "film", group: "look" },
  wrap: { area: "modifications", name: "Vinyl wrap", why: "A new look you can undo", headline: "A new look", picture: "front", object: "layers", material: "film", group: "look" },
  tint: { area: "modifications", name: "Sun film", why: "Less heat and glare", headline: "A cooler cabin", picture: "glass", object: "ceramic", material: "film", group: "look" },
  other: { area: "modifications", name: "Service", why: "", headline: "Made for your car", picture: "front", object: "services", material: "steel", group: "look" },
};
/** Every word the Services pages say about a kind of work, for the honest-copy check. */
export const serviceWords = KIND;
const FITS: Readonly<Record<Group, { yes: string; no: string }>> = {
  coat: { yes: "It parks outside, or you want easy washing", no: "Stone chips are the worry. That needs film." },
  film: { yes: "A new car, highways, or a colour you love", no: "You sell the car within a year" },
  small: { yes: "You want this part to stay clean longer", no: "The part is damaged. It needs repair first." },
  clean: { yes: "Family, pets, food, or a used car", no: "It only needs a dusting. Take a wash." },
  wash: { yes: "Every two to three weeks", no: "The paint feels rough. Ask us about polishing." },
  fix: { yes: "Something feels different, or a trip is near", no: "The car does not start. Call us first." },
  look: { yes: "You want a change you can undo", no: "The paint is peeling. It needs repair first." },
};

export const kindOf = (s: Service): ServiceKind => serviceKind(s);
export const kindWords = (kind: ServiceKind): KindWords => KIND[kind];
/** A quick vacuum is asked for with a wash, not with a deep clean. */
const isVacuum = (s: Service) => serviceKind(s) === "inside" && /vacuum/i.test(s.name);
export const areaOf = (s: Service): AreaKey => (isVacuum(s) ? "wash" : KIND[serviceKind(s)].area);
export const fitsOf = (s: Service): { yes: string; no: string } =>
  isVacuum(s) ? { yes: "Dust, crumbs and a dull dashboard", no: "There are stains. Take the deep clean." } : FITS[KIND[serviceKind(s)].group];
/** The line over the picture. A quick vacuum never borrows the deep clean's promise. */
export const headlineOf = (s: Service): string => (isVacuum(s) ? "Dust and crumbs, gone" : KIND[serviceKind(s)].headline);
export const protectsPaint = (kind: ServiceKind): "coating" | "film" | null => (kind === "ceramic" ? "coating" : kind === "film" ? "film" : null);

const house = (brand: string | null | undefined) => !brand || brand === "Standard" || brand === "Add-ons" || brand === "AutoDeck Care";
const branded = (s: Service) => (house(s.brand) ? null : s.brand!);
/** What it is, in plain words. The product name goes under it. */
export function plainName(s: Service): string {
  const kind = serviceKind(s);
  if (kind === "film" && isMatte(s)) return "Matte film";
  if (kind === "ceramic") return /graphene/i.test(s.name) ? "Graphene coating" : /borophene/i.test(s.name) ? "Borophene coating" : KIND.ceramic.name;
  // Washes, repairs and cleaning are known by the name on the menu.
  return ["wash", "inside", "full-detail", "repair", "other"].includes(kind) ? s.name : KIND[kind].name;
}
/** The product on its own, without the brand: "Graphene Matrix". */
export function productName(s: Service): string {
  const name = branded(s) ? productDisplayName(s) : "";
  // "3M film" without its brand is only "film": the kind of work says more.
  return !name || /^film$/i.test(name) ? plainName(s) : name;
}

/** Years the maker states for this exact product, or null. Never a promise by the studio. */
export function makerYears(s: Service): number | null {
  const m = manufacturerWarranty(s.name)?.duration.match(/^(\d+) years?$/);
  return m ? Number(m[1]) : null;
}
/** One checkable fact: the maker's warranty, else the reason for this kind of work. */
export function oneFact(s: Service): string {
  const years = makerYears(s), term = manufacturerWarranty(s.name)?.duration;
  if (years) return `${years}-year maker\u2019s warranty`;
  if (term && /lifetime/i.test(term)) return "Maker\u2019s lifetime warranty";
  if (isVacuum(s)) return "Dust and crumbs out";
  return KIND[serviceKind(s)].why;
}
/** One short line for a row: the word that sets this choice apart, with the maker's years when they are known. */
export function rowFact(s: Service, word: string): string {
  const years = makerYears(s), why = KIND[serviceKind(s)].why;
  if (years) return `${word}, ${years}-year warranty`;
  return isVacuum(s) || kindOf(s) === "wash" || word.length + why.length > 32 ? word : `${word}. ${why}`;
}
/** The price spread over the maker's warranty, to the nearest ₹5. A way to compare, not an instalment. */
export function monthlyLine(s: Service, pricePaise: number | null): string | null {
  const years = makerYears(s);
  if (!years || !pricePaise || pricePaise <= 0) return null;
  const month = Math.round(pricePaise / 100 / (years * 12) / 5) * 5;
  return month > 0 ? `about \u20b9${month.toLocaleString("en-IN")} a month` : null;
}
export const asksForPrice = (s: Service): boolean => s.priceOnRequest === true || reviewedQuoteRequired(s);
const isMatte = (s: Service) => /\bmatte\b/i.test(`${s.name} ${s.description ?? ""}`);
/** Cheapest first; work priced on request comes last, in menu order. */
export const byPrice = (list: readonly Service[]): Service[] => [...list].sort((a, b) => Number(asksForPrice(a)) - Number(asksForPrice(b)) || a.basePrice - b.basePrice || a.name.localeCompare(b.name));
export const ofKinds = (all: readonly Service[], kinds: readonly ServiceKind[]): Service[] => all.filter((s) => kinds.includes(serviceKind(s)));

/** Our picks, by what they do for the money. A product taken off the menu is skipped and the next rule decides. */
const PICKS: Readonly<Record<string, { best: string[]; less: string[]; more: string[]; moreWord: string }>> = {
  chips: { best: ["svc-ppf-garware-premium"], less: ["enquiry_pps-spray"], more: ["svc-ppf-llumar-valor"], moreWord: "Lasts longest" },
  dirt: { best: ["svc-brand-kovalent-graphene-matrix"], less: ["menu-coat-kovalent-prolong"], more: ["menu-coat-kovalent-borophene"], moreWord: "Does more" },
  heat: { best: ["svc_2f341c450be046784da9d4e9e0174a4f"], less: [], more: [], moreWord: "Does more" },
  detail: { best: ["svc-wash-detail-spa"], less: ["menu-wash-interior"], more: [], moreWord: "Does more" },
  wash: { best: ["svc-wash-premium"], less: ["svc-wash-regular"], more: ["menu-wash-exterior"], moreWord: "Does more" },
  modifications: { best: ["svc_a8312652a42f450289009cac7742e7df"], less: [], more: [], moreWord: "Does more" },
};
export interface AreaPick { best: Service; less: Service | null; more: Service | null; moreWord: string }

export function pickFor(key: string, list: readonly Service[], colour?: string | null): AreaPick | null {
  const rule = PICKS[key], matteCar = /\bmatte\b/i.test(colour ?? "");
  // Matte paint needs the matte product; shiny paint never gets it by default.
  const matte = list.filter(isMatte), fit = matteCar && matte.length ? matte : list.filter((s) => !isMatte(s));
  const sorted = byPrice(fit.filter((s) => !s.customerMenu?.bookingMode));
  const first = (ids: string[] | undefined) => ids?.map((id) => sorted.find((s) => s.id === id)).find(Boolean) ?? null;
  const best = first(rule?.best) ?? sorted[Math.floor((sorted.length - 1) / 2)];
  if (!best) return null;
  const priced = sorted.filter((s) => !asksForPrice(s) && s.id !== best.id);
  const named = (s: Service | null, ok: (x: Service) => boolean) => (s && ok(s) ? s : null);
  const less = named(first(rule?.less), (s) => s.basePrice < best.basePrice) ?? priced.find((s) => s.basePrice < best.basePrice) ?? null;
  const more = named(first(rule?.more), (s) => s.basePrice > best.basePrice) ?? [...priced].reverse().find((s) => s.basePrice > best.basePrice) ?? null;
  return { best, less, more, moreWord: rule?.moreWord ?? "Does more" };
}

export interface KindRow { kind: ServiceKind; name: string; why: string; object: FloatingObjectName; services: Service[] }
/** One row for each kind of work, never one for each product. */
export function kindRows(all: readonly Service[], kinds: readonly ServiceKind[]): KindRow[] {
  return kinds.flatMap((kind) => {
    const services = byPrice(ofKinds(all, [kind])), w = KIND[kind];
    return services.length ? [{ kind, name: w.name, why: w.why, object: w.object, services }] : [];
  });
}

/** A full list: what opens behind "See all". `family` is the menu family, so old links keep working. */
export interface ServiceListView { title: string; object: FloatingObjectName; kinds: readonly ServiceKind[]; family: string; home: ServiceHomeKey }
export interface AreaView { area: AreaKey; worry: Worry; list: ServiceListView | null }
const LIST_KIND: Readonly<Record<string, ServiceKind>> = {
  PPF: "film", PPS: "sprayed-film", Ceramic: "ceramic", "Film aftercare": "film-coating", "Paint sealant": "sealant", Maintenance: "top-up", Glass: "glass",
  "Wheels & trim": "wheels", Leather: "leather", Fabric: "fabric", Underbody: "underbody", "Headlight restoration": "lights", "Trim restoration": "trim", "Tyres & rubber": "tyres",
  "Colour PPF": "colour-film", Wraps: "wrap", "Window tint": "tint",
};
/** Where an address leads. Every old Services link still opens the right place: `home=detailing&family=Glass` is glass, under Protect. */
export function areaView(path: ServicesPath): AreaView {
  const kind = path.family ? LIST_KIND[path.family] : undefined;
  if (kind) {
    const w = KIND[kind], worry = WORRIES.find((x) => x.kinds.includes(kind)) ?? WORRIES.find((x) => x.more.includes(kind));
    const group = w.area === "protect" || kind === "tint" ? WORRIES.find((x) => x.kinds.includes(kind)) : undefined;
    return { area: w.area, worry: worry?.key ?? "chips", list: { title: group?.all ?? (kind === "colour-film" ? "Every colour film" : w.name), object: w.object, kinds: group?.kinds ?? [kind], family: path.family!, home: path.home! } };
  }
  // Cleaning the cabin is detailing, whatever the menu files it under.
  const cabin = path.home === "washing" && (path.family === "Interior cleaning" || path.family === "Complete wash");
  const area = cabin ? "detail" : AREAS.find((a) => a.home === path.home)?.key ?? "protect";
  return { area, worry: "chips", list: null };
}
export const areaPath = (area: AreaKey): ServicesPath => ({ home: AREAS.find((a) => a.key === area)!.home });
/** The address of the full list for one kind of work. */
export function kindPath(kind: ServiceKind): ServicesPath {
  const family = Object.keys(LIST_KIND).find((f) => LIST_KIND[f] === kind);
  const home: ServiceHomeKey = ["film", "sprayed-film", "ceramic"].includes(kind) ? "paint" : ["colour-film", "wrap", "tint"].includes(kind) ? "modifications" : "detailing";
  return family ? { home, family } : areaPath(KIND[kind].area);
}

/** Three quick questions, for someone who does not know which service to pick. The answer is a page, never a booking. */
export const GUIDE = [
  { ask: "What do you notice most?", answers: [["dirt", "It gets dirty quickly"], ["dull", "The inside feels old"], ["chips", "I worry about stone chips"], ["wrong", "Something feels or sounds wrong"]] },
  { ask: "Where does it park?", answers: [["out", "Outside, in the sun"], ["in", "Under a roof"]] },
  { ask: "How long will you keep it?", answers: [["short", "Less than a year"], ["long", "Two years or more"]] },
] as const;
export type GuideAnswer = (typeof GUIDE)[number]["answers"][number][0];
/** The area to open and why. Null while a question is still open; a fault or a tired cabin needs no more questions. */
export function guideResult(a: readonly GuideAnswer[]): { area: AreaKey; worry: Worry; pick: string; why: string } | null {
  if (a[0] === "wrong") return { area: "repair", worry: "chips", pick: "repair", why: "Let us look first. You see the price before any work." };
  if (a[0] === "dull") return { area: "detail", worry: "chips", pick: "detail", why: "A deep clean brings the cabin back." };
  if (a.length < 3) return null;
  const short = a[2] === "short";
  if (a[0] === "chips") return short ? { area: "protect", worry: "chips", pick: "sprayed", why: "Covers the paint and costs less than full film." } : { area: "protect", worry: "chips", pick: "chips", why: "Only film takes the hit from small stones." };
  if (short) return { area: "wash", worry: "dirt", pick: "wash", why: "For less than a year, regular washes cost less than a coating." };
  return { area: "protect", worry: "dirt", pick: "dirt", why: a[1] === "out" ? "Outside, a coating keeps dust and rain marks from sticking." : "A coating makes every wash quicker." };
}

/** Three steps, in the customer's words. Days only, never bay hours. */
export function visitSteps(s: Service): Array<{ title: string; line: string }> {
  const group = KIND[serviceKind(s)].group, days = stayDays([s]);
  const back = days ? { title: `Yours again in ${days} days`, line: "It rests with us, then you get photos" } : { title: "Ready the same day", line: "You get a message when it is done" };
  if (group === "coat") return [{ title: "Wash and prepare", line: "Clean paint first" }, { title: "Coating goes on", line: "Panel by panel, under our lights" }, back];
  if (group === "film") return [{ title: "Wash and prepare", line: "Every panel is cleaned" }, serviceKind(s) === "film" ? { title: "Film is fitted", line: "Edges tucked in by hand" } : { title: "Film is sprayed on", line: "Layer by layer" }, back];
  if (group === "look") return [{ title: "Tell us what you want", line: "A few taps" }, { title: "You get a price", line: "Work starts only after your yes" }, { title: "We fit it", line: days ? `It stays with us ${days} days` : "You get a message when it is done" }];
  if (group === "fix") return [{ title: "Drop it off", line: "At the studio, on the day you pick" }, { title: "We check it", line: "You see what we find" }, { title: "You say yes", line: "Only then do we start extra work" }];
  return [{ title: "Drop it off", line: "At the studio, on the day you pick" }, { title: "We do the work", line: "Follow it on your phone" }, back];
}
