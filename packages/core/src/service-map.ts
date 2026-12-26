// The services rulebook: where each service sits on the car, and what follows from that (owner, 24 Dec 2026:
// "restructure ... how those services get interconnected and not overlapping").
//
// Every service belongs to one KIND, read from the menu family Admin gives it, never from a list of ids: a product
// added in Admin tomorrow follows the same rules. Each kind has a PLACE on the car. Two services in one place are a
// choice; services in different places can share a visit. Pure: no prices are set here, nothing is stored.
import { servicePlacement } from "./catalogue-display.js";
import type { Service } from "./types/service.js";

export type ServiceKind =
  | "film" | "sprayed-film" | "colour-film" | "wrap"
  | "ceramic" | "ppc" | "film-coating" | "sealant" | "top-up"
  | "wash" | "inside" | "full-detail"
  | "glass" | "tint" | "leather" | "fabric" | "wheels" | "tyres" | "trim" | "lights" | "underbody"
  | "repair" | "other";
/** `skin` is the layer over the paint; `top` is the coat over that. */
export type ServicePlace = "skin" | "top" | "wash" | "inside" | "glass" | "tint" | "leather" | "fabric" | "wheels" | "tyres" | "trim" | "lights" | "underbody" | "repair" | "other";
export type MapService = Pick<Service, "name" | "category" | "customerMenu" | "description"> & { id?: string };

const KIND_OF_FAMILY: Readonly<Record<string, ServiceKind>> = {
  PPF: "film", PPS: "sprayed-film", "Colour PPF": "colour-film", Wraps: "wrap", Ceramic: "ceramic", PPC: "ppc",
  "Film aftercare": "film-coating", "Paint sealant": "sealant", Maintenance: "top-up",
  "Exterior wash": "wash", "Interior cleaning": "inside", "Complete wash": "full-detail",
  Glass: "glass", "Window tint": "tint", Leather: "leather", Fabric: "fabric", "Wheels & trim": "wheels",
  "Tyres & rubber": "tyres", "Trim restoration": "trim", "Headlight restoration": "lights", Underbody: "underbody",
};
const PLACE: Readonly<Record<ServiceKind, ServicePlace>> = {
  film: "skin", "sprayed-film": "skin", "colour-film": "skin", wrap: "skin", ppc: "skin",
  ceramic: "top", "film-coating": "top", sealant: "top", "top-up": "top",
  wash: "wash", inside: "inside", "full-detail": "wash",
  glass: "glass", tint: "tint", leather: "leather", fabric: "fabric", wheels: "wheels", tyres: "tyres", trim: "trim",
  lights: "lights", underbody: "underbody", repair: "repair", other: "other",
};
/** Order of work: greasy work first, then clean, polish, film, coat, the small surfaces, and window film last. */
const STEP: Readonly<Record<ServicePlace, number>> = {
  repair: 0, underbody: 1, wash: 2, inside: 3, lights: 4, skin: 5, top: 6, other: 7, trim: 8, wheels: 8, tyres: 8, glass: 8, leather: 9, fabric: 9, tint: 10,
};

export function serviceKind(s: MapService): ServiceKind {
  const at = servicePlacement({ ...s, id: s.id ?? "" });
  const byFamily = at ? KIND_OF_FAMILY[at.family] : undefined;
  // The stored category decides film and ceramic; the menu family only says which film.
  if (byFamily === "ppc") return "ppc";
  if (s.category === "ceramic") return "ceramic";
  if (s.category === "ppf") return byFamily && PLACE[byFamily] === "skin" ? byFamily : "film";
  if (byFamily) return byFamily;
  return at?.home === "garage" ? "repair" : "other";
}
export const servicePlace = (s: MapService): ServicePlace => PLACE[serviceKind(s)];

/** Where the studio does this work and how long it holds the bay (owner, 24 Dec 2026: film 8 hours, ceramic 6; every
 *  coating, wrap and film belongs to the studio team, repairs to the garage). Null when the menu already says so. */
export function bayAndHours(s: MapService & Pick<Service, "requiredBayType" | "estimatedDurationMinutes">): Pick<Service, "requiredBayType" | "estimatedDurationMinutes"> | null {
  const kind = serviceKind(s);
  // Inside & Out Detail is 4 hours of work in a wash bay (owner, 24 Dec 2026).
  if (kind === "full-detail") return s.estimatedDurationMinutes > 0 && s.estimatedDurationMinutes !== 240 ? { requiredBayType: s.requiredBayType, estimatedDurationMinutes: 240 } : null;
  if (["wash", "inside", "repair", "other"].includes(kind)) return null;
  const hours = kind === "film" || kind === "sprayed-film" ? 480 : kind === "ceramic" || kind === "ppc" ? 360 : null;
  // No time yet means the price and time come after a look. That stays.
  const next = { requiredBayType: "protection" as const, estimatedDurationMinutes: hours && s.estimatedDurationMinutes > 0 ? hours : s.estimatedDurationMinutes };
  return next.requiredBayType === s.requiredBayType && next.estimatedDurationMinutes === s.estimatedDurationMinutes ? null : next;
}

/** The same services in the order the work is done. Services on the same step keep the order they were chosen in. */
export function inWorkOrder<S extends MapService>(services: readonly S[]): S[] {
  return services.map((s, i) => ({ s, i, step: STEP[servicePlace(s)] })).sort((a, b) => a.step - b.step || a.i - b.i).map((x) => x.s);
}

const ONE_OF: Partial<Record<ServicePlace, string>> = { glass: "glass", fabric: "fabric", leather: "leather", trim: "trim", wheels: "wheels", tint: "window film" };

/** Two services that want the same place on the car, or null. Work already INSIDE another service is `includedWork`. */
export function samePlace<S extends MapService>(services: readonly S[]): { a: S; b: S; text: string } | null {
  for (const [i, a] of services.entries()) for (const b of services.slice(i + 1)) {
    const ka = serviceKind(a), kb = serviceKind(b), place = PLACE[ka];
    const both = `${a.name} and ${b.name}`;
    if (place === PLACE[kb]) {
      if (ka === kb && (ka === "film" || ka === "sprayed-film")) return { a, b, text: `${both} are alternative paint protection films. Choose one for this booking.` };
      if (ka === kb && ka === "ceramic") return { a, b, text: `${both} are alternative ceramic coatings. Choose one for this booking.` };
      if (ka === kb && ka === "ppc") return { a, b, text: `${both} are alternative paint protection coatings. Choose one for this booking.` };
      if (place === "skin") return { a, b, text: `${both} both cover the paint. Choose one.` };
      if (place === "top") return { a, b, text: `${both} are both the top layer on the paint. Choose one.` };
      const label = ONE_OF[place];
      if (label) return { a, b, text: `${both} are choices for ${label}. Choose one option for this treatment. You can add other services.` };
    }
    // PPC is one thick layer that stays the top layer: nothing is coated over it the same day.
    if ((ka === "ppc" && PLACE[kb] === "top") || (kb === "ppc" && place === "top")) return { a, b, text: `${both} both finish the paint. Choose one.` };
    // A coat needs bare, clean paint or film: wax or sealant from the same day would sit under it.
    const [coat, wash] = place === "top" ? [a, b] : [b, a];
    if (PLACE[serviceKind(coat)] === "top" && serviceKind(coat) !== "ceramic" && endsInWax(wash))
      return { a, b, text: `${coat.name} and ${wash.name} both finish the paint. With ${coat.name}, a plain wash is enough.` };
  }
  return null;
}
const endsInWax = (s: MapService) =>
  ["wash", "full-detail"].includes(serviceKind(s)) && /\bwax\b|\bseal(ant)?\b/i.test((s.name + "\n" + s.description).replace(/no wax or sealant/gi, ""));

export interface CarOnRecord {
  /** Layers on record for this car. Leave out when nothing is known: then the customer is asked. */
  film?: boolean;
  ceramic?: boolean;
  /** The paint colour name, for matte paint. */
  colour?: string | null;
}
export interface VisitQuestion { service: string; text: string }

const isMatte = (s: MapService) => ["skin", "top"].includes(servicePlace(s)) && /\bmatte\b/i.test(`${s.name} ${s.description}`);

/** What must be true of the car for this work to make sense. Never refuses: a car can carry work we have no record of. */
export function visitQuestions(services: readonly MapService[], car: CarOnRecord = {}): VisitQuestion[] {
  const kinds = services.map(serviceKind);
  const filmToday = kinds.some((k) => k === "film" || k === "colour-film");
  const matteCar = /\bmatte\b/i.test(car.colour ?? "");
  const out: VisitQuestion[] = [];
  services.forEach((s) => {
    const kind = serviceKind(s), ask = (text: string) => out.push({ service: s.name, text });
    if (kind === "film-coating" && !filmToday && !car.film) ask("This goes over paint film. Does your car have film?");
    if (kind === "top-up" && !car.ceramic) ask("This tops up a coating. Does your car already have one?");
    if (kind === "ceramic" && isMatte(s) && !matteCar) ask("This is made for matte paint. Is your paint matte?");
    if (kind === "ceramic" && !isMatte(s) && matteCar) ask("Your paint is matte. A matte coating keeps the look.");
    if (PLACE[kind] === "skin" && isMatte(s) && !matteCar) ask("This film turns shiny paint matte. Is that the look you want?");
    if (PLACE[kind] === "skin" && car.film) ask("Your car already has film. We check it before anything goes on.");
    else if (kind === "ppc" && car.ceramic) ask("Your car has a coating. It comes off first, so we check it with you.");
    else if (PLACE[kind] === "skin" && car.ceramic) ask("Your car has a coating. Film needs it taken off first, so we check it with you.");
  });
  return out;
}

const GOES_WITH: Partial<Record<ServiceKind, readonly (readonly [ServiceKind, string])[]>> = {
  film: [["film-coating", "Keeps the film clean"], ["glass", "Rain rolls off"], ["wheels", "Brake dust rinses off"]],
  "sprayed-film": [["glass", "Rain rolls off"], ["wheels", "Brake dust rinses off"], ["leather", "Spills wipe off"]],
  ceramic: [["glass", "Rain rolls off"], ["wheels", "Brake dust rinses off"], ["inside", "The cabin to match"]],
  ppc: [["glass", "Rain rolls off"], ["wheels", "Brake dust rinses off"], ["inside", "The cabin to match"]],
  "colour-film": [["tint", "A cooler cabin"], ["wheels", "Brake dust rinses off"], ["lights", "Clear lights again"]],
  wrap: [["tint", "A cooler cabin"], ["trim", "Black trim, black again"], ["lights", "Clear lights again"]],
  inside: [["leather", "Spills wipe off"], ["fabric", "Resists stains"], ["glass", "Rain rolls off"]],
  "full-detail": [["leather", "Spills wipe off"], ["glass", "Rain rolls off"], ["lights", "Clear lights again"]],
  wash: [["lights", "Clear lights again"], ["tyres", "Care for the tyres"], ["glass", "Rain rolls off"]],
  tint: [["glass", "Rain rolls off"], ["leather", "Slows fading"]],
  repair: [["wash", "Leaves clean"], ["underbody", "Guards the underside"], ["lights", "Brighter at night"]],
};

/** What fits next to this visit: the lowest-priced option of each kind, never one that clashes. */
export function goesWith<S extends MapService & Pick<Service, "basePrice">>(chosen: readonly S[], menu: readonly S[], clash: (services: readonly S[]) => string | null, limit = 3): Array<{ service: S; why: string }> {
  const out: Array<{ service: S; why: string }> = [];
  const seen = new Set<ServiceKind>(chosen.map(serviceKind));
  // Repairs suggest last: the paint and the cabin say more about what the car needs next to them.
  for (const s of [...chosen].sort((a, b) => Number(serviceKind(a) === "repair") - Number(serviceKind(b) === "repair"))) {
    for (const [kind, why] of GOES_WITH[serviceKind(s)] ?? []) {
      if (out.length >= limit) return out;
      if (seen.has(kind)) continue;
      const service = menu.filter((m) => serviceKind(m) === kind && !isMatte(m)).sort((a, b) => a.basePrice - b.basePrice).find((m) => !clash([...chosen, ...out.map((x) => x.service), m]));
      if (!service) continue;
      seen.add(kind);
      out.push({ service, why });
    }
  }
  return out;
}

/** Days before the next wash or before windows go down. Makers differ, so these are the careful end; the maker's card wins. */
export const SETTLE_DAYS: Partial<Record<ServiceKind, { days: number; text: string }>> = {
  film: { days: 3, text: "No wash for 3 days" },
  "colour-film": { days: 3, text: "No wash for 3 days" },
  ceramic: { days: 7, text: "No wash for 7 days" },
  ppc: { days: 7, text: "No wash for 7 days" },
  "film-coating": { days: 7, text: "No wash for 7 days" },
  tint: { days: 5, text: "Windows stay up for 5 days" },
};
export interface VisitWait { kind: "wash" | "windows"; days: number; text: string }
/** What must wait after the whole visit: the longest wait of each sort, once. */
export function visitWaits(services: readonly MapService[]): VisitWait[] {
  const rows = services.flatMap((s) => { const x = SETTLE_DAYS[serviceKind(s)]; return x ? [{ ...x, kind: x.text.startsWith("Windows") ? "windows" as const : "wash" as const }] : []; }).sort((a, b) => b.days - a.days);
  return (["wash", "windows"] as const).flatMap((kind) => rows.find((x) => x.kind === kind) ?? []);
}
export const visitAfterCare = (services: readonly MapService[]): string[] => visitWaits(services).map((x) => x.text);
