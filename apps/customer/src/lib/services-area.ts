// What the customer sees under Services: five areas, one clear pick in each, and the short words for every kind of work.
// Which kind a service is, and what clashes with what, is the shared rulebook in core. No price is worked out here.
import { PROTECTION_LEVELS, SERVICE_AREAS, SERVICE_WORDS, isQuickVacuum, serviceArea, serviceFits, serviceKind, stayDays, type Service, type ServiceArea, type ServiceHomeKey, type ServiceKind, type ServicePicture, type ServiceWords, type ProtectionCosmeticKind } from "@autodeck/core";
import type { FloatingObjectName } from "../ui/FloatingObject";
import type { Material } from "../ui/floor";
import { makerWarranty } from "@autodeck/core";
import { productDisplayName } from "./product-display-name";
import type { ServicesPath } from "./services-navigation";

export type AreaKey = ServiceArea;
/** The four paint protections, lightest to strongest: the tabs inside Protect. */
export type Level = ProtectionCosmeticKind;
/** Pictures in public/services: one set per paint, except the cabin. */
export type ScenePicture = ServicePicture;
export const AREAS = SERVICE_AREAS;
export const LEVELS = PROTECTION_LEVELS;

/** The words come from core, shared with the website. The object and the material belong to this app. */
type KindWords = ServiceWords & { object: FloatingObjectName; material: Material };
const LOOK: Readonly<Record<ServiceKind, { object: FloatingObjectName; material: Material }>> = {
  film: { object: "layers", material: "steel" },
  "sprayed-film": { object: "layers", material: "steel" },
  ceramic: { object: "ceramic", material: "lacquer" },
  ppc: { object: "ceramic", material: "lacquer" },
  "film-coating": { object: "ceramic", material: "lacquer" },
  sealant: { object: "ceramic", material: "lacquer" },
  "top-up": { object: "ceramic", material: "lacquer" },
  glass: { object: "ceramic", material: "water" },
  wheels: { object: "ceramic", material: "steel" },
  leather: { object: "surface", material: "foam" },
  fabric: { object: "surface", material: "foam" },
  underbody: { object: "ceramic", material: "steel" },
  "full-detail": { object: "surface", material: "foam" },
  inside: { object: "surface", material: "foam" },
  lights: { object: "surface", material: "foam" },
  trim: { object: "layers", material: "foam" },
  tyres: { object: "tools", material: "foam" },
  wash: { object: "wash", material: "water" },
  repair: { object: "tools", material: "steel" },
  "colour-film": { object: "layers", material: "film" },
  wrap: { object: "layers", material: "film" },
  tint: { object: "ceramic", material: "film" },
  other: { object: "services", material: "steel" },
};
const KIND = Object.fromEntries((Object.keys(LOOK) as ServiceKind[]).map((k) => [k, { ...SERVICE_WORDS[k], ...LOOK[k] }])) as Record<ServiceKind, KindWords>;
export const kindOf = (s: Service): ServiceKind => serviceKind(s);
export const kindWords = (kind: ServiceKind): KindWords => KIND[kind];
const isVacuum = isQuickVacuum;
export const areaOf = (s: Service): AreaKey => serviceArea(s);
export const fitsOf = (s: Service): { yes: string; no: string } => serviceFits(s);
/** The line over the picture. A quick vacuum never borrows the deep clean's promise. */
export const headlineOf = (s: Service): string => (isVacuum(s) ? "Dust and crumbs, gone" : KIND[serviceKind(s)].headline);
export const protectsPaint = (kind: ServiceKind): "coating" | "film" | null => (kind === "ceramic" || kind === "ppc" ? "coating" : kind === "film" ? "film" : null);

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
  const m = makerWarranty(s.name)?.duration.match(/^(\d+) years?$/);
  return m ? Number(m[1]) : null;
}
/** One checkable fact: the maker's warranty, else the reason for this kind of work. */
export function oneFact(s: Service): string {
  const years = makerYears(s), term = makerWarranty(s.name)?.duration;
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
/** The four reviewed window tints are priced by the studio for each car. A saved menu choice wins. */
const TINTS = new Set(["svc_27492a910747236a1fbfeeffa84f4017", "svc_2f341c450be046784da9d4e9e0174a4f", "svc_b020022e661acabd1a65ca79886fae98", "svc_c92af73f10c3107a395e31fb65b1ce5c"]);
export const asksForPrice = (s: Service): boolean => s.priceOnRequest === true || (s.customerMenu ? s.customerMenu.priceMode === "inspection" : TINTS.has(s.id));
const isMatte = (s: Service) => /\bmatte\b/i.test(`${s.name} ${s.description ?? ""}`);
/** Cheapest first; work priced on request comes last, in menu order. */
export const byPrice = (list: readonly Service[]): Service[] => [...list].sort((a, b) => Number(asksForPrice(a)) - Number(asksForPrice(b)) || a.basePrice - b.basePrice || a.name.localeCompare(b.name));
export const ofKinds = (all: readonly Service[], kinds: readonly ServiceKind[]): Service[] => all.filter((s) => kinds.includes(serviceKind(s)));

/** Our picks, by what they do for the money. A product taken off the menu is skipped and the next rule decides. */
const PICKS: Readonly<Record<string, { best: string[]; less: string[]; more: string[]; moreWord: string }>> = {
  ppf: { best: ["svc-ppf-garware-premium"], less: [], more: ["svc-ppf-llumar-valor"], moreWord: "Lasts longest" },
  ceramic: { best: ["svc-brand-kovalent-graphene-matrix"], less: ["menu-coat-kovalent-prolong"], more: ["menu-coat-kovalent-borophene"], moreWord: "Does more" },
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
export interface AreaView { area: AreaKey; level: Level; list: ServiceListView | null }
const LIST_KIND: Readonly<Record<string, ServiceKind>> = {
  PPF: "film", PPS: "sprayed-film", Ceramic: "ceramic", PPC: "ppc", "Film aftercare": "film-coating", "Paint sealant": "sealant", Maintenance: "top-up", Glass: "glass",
  "Wheels & trim": "wheels", Leather: "leather", Fabric: "fabric", Underbody: "underbody", "Headlight restoration": "lights", "Trim restoration": "trim", "Tyres & rubber": "tyres",
  "Colour PPF": "colour-film", Wraps: "wrap", "Window tint": "tint",
};
/** Where an address leads. Every old Services link still opens the right place: `home=detailing&family=Glass` is glass, under Protect. */
export function areaView(path: ServicesPath): AreaView {
  const kind = path.family ? LIST_KIND[path.family] : undefined;
  if (kind) {
    const w = KIND[kind], own = LEVELS.find((x) => x.kind === kind), level = own ?? LEVELS.find((x) => x.more.includes(kind));
    return { area: w.area, level: level?.key ?? "ppf", list: { title: own?.all ?? (kind === "colour-film" ? "Every colour film" : kind === "tint" ? "Every sun film" : w.name), object: w.object, kinds: [kind], family: path.family!, home: path.home! } };
  }
  // Cleaning the cabin is detailing, whatever the menu files it under.
  const cabin = path.home === "washing" && (path.family === "Interior cleaning" || path.family === "Complete wash");
  const area = cabin ? "detail" : AREAS.find((a) => a.home === path.home)?.key ?? "protect";
  return { area, level: "ppf", list: null };
}
export const areaPath = (area: AreaKey): ServicesPath => ({ home: AREAS.find((a) => a.key === area)!.home });
/** The address of the full list for one kind of work. */
export function kindPath(kind: ServiceKind): ServicesPath {
  const family = Object.keys(LIST_KIND).find((f) => LIST_KIND[f] === kind);
  const home: ServiceHomeKey = ["film", "sprayed-film", "ceramic", "ppc"].includes(kind) ? "paint" : ["colour-film", "wrap", "tint"].includes(kind) ? "modifications" : "detailing";
  return family ? { home, family } : areaPath(KIND[kind].area);
}

/** Three quick questions, for someone who does not know which service to pick. The answer is a page, never a booking. */
export const GUIDE = [
  { ask: "What do you notice most?", answers: [["dirt", "It gets dirty quickly"], ["dull", "The inside feels old"], ["scratch", "It scratches easily"], ["chips", "I worry about stone chips"], ["wrong", "Something feels or sounds wrong"]] },
  { ask: "Where does it park?", answers: [["out", "Outside, in the sun"], ["in", "Under a roof"]] },
  { ask: "How long will you keep it?", answers: [["short", "Less than a year"], ["long", "Two years or more"]] },
] as const;
export type GuideAnswer = (typeof GUIDE)[number]["answers"][number][0];
/** The area to open and why. Null while a question is still open; a fault or a tired cabin needs no more questions. */
export function guideResult(a: readonly GuideAnswer[]): { area: AreaKey; level: Level; pick: string; why: string } | null {
  if (a[0] === "wrong") return { area: "repair", level: "ppf", pick: "repair", why: "Let us look first. You see the price before any work." };
  if (a[0] === "dull") return { area: "detail", level: "ppf", pick: "detail", why: "A deep clean brings the cabin back." };
  if (a.length < 3) return null;
  const short = a[2] === "short";
  if (a[0] === "chips") return short ? { area: "protect", level: "pps", pick: "pps", why: "Covers the paint and costs less than full film." } : { area: "protect", level: "ppf", pick: "ppf", why: "Only film takes the hit from small stones." };
  if (a[0] === "scratch") return short ? { area: "protect", level: "pps", pick: "pps", why: "Takes light scratches, and peels off later." } : { area: "protect", level: "ppc", pick: "ppc", why: "A thicker coat than ceramic, for light scratches." };
  if (short) return { area: "wash", level: "ceramic", pick: "wash", why: "For less than a year, regular washes cost less than a coating." };
  return { area: "protect", level: "ceramic", pick: "ceramic", why: a[1] === "out" ? "Outside, a coating keeps dust and rain marks from sticking." : "A coating makes every wash quicker." };
}

/** Three steps, in the customer's words. Days only, never bay hours. */
export function visitSteps(s: Service): Array<{ title: string; line: string }> {
  const group = KIND[serviceKind(s)].group, days = stayDays([s]);
  const back = days ? { title: `Yours again in ${days} days`, line: "It rests with us, then you get photos" } : { title: "Ready the same day", line: "You get a message when it is done" };
  if (group === "thick") return [{ title: "Wash and polish", line: "Clean, smooth paint first" }, { title: "One thick layer goes on", line: "Panel by panel, under our lights" }, back];
  if (group === "coat") return [{ title: "Wash and prepare", line: "Clean paint first" }, { title: "Coating goes on", line: "Panel by panel, under our lights" }, back];
  if (group === "film" || group === "spray") return [{ title: "Wash and prepare", line: "Every panel is cleaned" }, serviceKind(s) === "film" ? { title: "Film is fitted", line: "Edges tucked in by hand" } : { title: "Film is sprayed on", line: "Layer by layer" }, back];
  if (group === "look") return [{ title: "Tell us what you want", line: "A few taps" }, { title: "You get a price", line: "Work starts only after your yes" }, { title: "We fit it", line: days ? `It stays with us ${days} days` : "You get a message when it is done" }];
  if (group === "fix") return [{ title: "Drop it off", line: "At the studio, on the day you pick" }, { title: "We check it", line: "You see what we find" }, { title: "You say yes", line: "Only then do we start extra work" }];
  return [{ title: "Drop it off", line: "At the studio, on the day you pick" }, { title: "We do the work", line: "Follow it on your phone" }, back];
}
