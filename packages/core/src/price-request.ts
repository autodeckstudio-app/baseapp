// "Get a price" for work whose price depends on the car (owner, 24 Dec 2026: "ask a price is opening something that is
// relatable for garage only not modifications or protection"). The customer answers one or two questions that fit the
// work, the office sends a price. Garage work keeps its own way: a free look at the car first, then the quote.
// Pure: the answers become the words the office reads. No price is set here.
import { servicePlacement } from "./catalogue-display.js";
import { reviewedQuoteRequired } from "./catalogue-price-display.js";
import { serviceKind, type MapService, type ServiceKind } from "./service-map.js";
import type { Service } from "./types/service.js";

const AREAS: ReadonlySet<string> = new Set(["paint", "detailing", "washing", "modifications"]);

/** True when the customer can ask for a price in the app. Garage work and work done offline never do. */
export function pricedByRequest(s: MapService & Partial<Pick<Service, "priceOnRequest">>): boolean {
  if (s.customerMenu?.bookingMode) return false;
  const area = servicePlacement({ ...s, id: s.id ?? "" })?.home;
  return !!area && AREAS.has(area) && (s.priceOnRequest === true || reviewedQuoteRequired({ ...(s.id ? { id: s.id } : {}), ...(s.customerMenu ? { customerMenu: s.customerMenu } : {}) }));
}

export interface PriceQuestion { key: string; ask: string; choices: readonly string[] }
export interface PriceQuestions {
  /** One tap each. */
  pick: readonly PriceQuestion[];
  /** Asked in the customer's own words, when the work needs it. */
  write: { ask: string; example: string };
}

export const NOT_SURE = "Not sure";
const HOW_MUCH: PriceQuestion = { key: "Where", ask: "How much of the car?", choices: ["Full car", "Roof or bonnet", "A few parts", NOT_SURE] };
const FINISH: PriceQuestion = { key: "Finish", ask: "Which finish?", choices: ["Gloss", "Satin", "Matte", NOT_SURE] };
const PAINT: PriceQuestion = { key: "Paint now", ask: "How is the paint today?", choices: ["Like new", "Light scratches", "Deep scratches", NOT_SURE] };
const PROTECT: PriceQuestions = { pick: [{ ...HOW_MUCH, choices: ["Full car", "Front only", "A few parts", NOT_SURE] }, PAINT], write: { ask: "Anything else?", example: "Stone chips on the bonnet" } };
const COLOUR: PriceQuestions = { pick: [HOW_MUCH, FINISH], write: { ask: "Which colour?", example: "Dark green, or show me options" } };
const TINT: PriceQuestions = {
  pick: [
    { key: "Windows", ask: "Which windows?", choices: ["All windows", "Sides and back", "Windscreen", NOT_SURE] },
    { key: "Look", ask: "How should it look?", choices: ["Clear, only cooler", "Light tint", "As dark as the law allows", NOT_SURE] },
  ],
  write: { ask: "Anything else?", example: "Old film to be removed" },
};
const PLAIN: PriceQuestions = { pick: [], write: { ask: "What do you need?", example: "Tell us in a few words" } };

export function priceQuestions(kind: ServiceKind): PriceQuestions {
  if (kind === "tint") return TINT;
  if (kind === "colour-film" || kind === "wrap") return COLOUR;
  if (["film", "sprayed-film", "ceramic", "ppc", "film-coating", "sealant", "top-up"].includes(kind)) return PROTECT;
  return PLAIN;
}
export const priceQuestionsFor = (s: MapService): PriceQuestions => priceQuestions(serviceKind(s));

/** The customer's answers as one line per question, or null while something is still missing. */
export function priceRequestText(q: PriceQuestions, picked: Readonly<Record<string, string>>, words: string): string | null {
  const said = words.trim().slice(0, 500);
  if (q.pick.some((p) => !p.choices.includes(picked[p.key] ?? ""))) return null;
  if (!q.pick.length && !said) return null;
  return [...q.pick.map((p) => `${p.key}: ${picked[p.key]}`), ...(said ? [`${q.write.ask.startsWith("Which colour") ? "Colour" : "Note"}: ${said}`] : [])].join("\n");
}

/** What a request says: the work on the first line, the customer's answers below it. */
export const askedWork = (coverage: string): { work: string; answers: string } => {
  const [work = "", ...rest] = coverage.split("\n");
  return { work, answers: rest.filter(Boolean).join(". ") };
};
