// The addresses people and search engines already know. Each one answers for a few kinds of work.
import type { ServiceKind } from "../../../../packages/core/src/service-map";
import type { ServiceHomeKey } from "../../../../packages/core/src/service-homes";

/** The five words Home starts with. */
export const AREAS = ["Protect", "Detail", "Wash", "Repair", "Modify"] as const;
export type Area = (typeof AREAS)[number];
/** What each area holds, in a few words, under its name on Home. */
export const AREA_LINES: Record<Area, string> = { Protect: "Ceramic, PPC, PPS, PPF", Detail: "Inside, lights and trim", Wash: "Foam, hand wash, vacuum", Repair: "Checks, battery, AC, wheels", Modify: "Colour film, wraps, sun film" };
/** One step of the work, with a picture or a clip of it when we have one. */
export interface Step { name: string; line: string; shot?: string }
export interface ServicePage {
  slug: string; name: string; title: string; headline: string; line: string; summary: string; area: Area; home: ServiceHomeKey; family?: string; kinds: ServiceKind[];
  photo: { file: string; alt: string; /** Which part must stay in view when the picture is cropped. */ at: string };
  /** How long it takes and what to mind after. */ time?: string;
  steps: Step[]; /** A real car from Our work. */ job?: string;
  /** For work that is asked for in your own words, not picked from a list. */ asks?: Array<{ name: string; line: string }>;
}
const COATING = "About 6 hours of work, then it dries outside. No wash for 7 days.";
const FILM = "About 8 hours of work. No wash for 3 days.";
export const SERVICE_PAGES: ServicePage[] = [
  { slug: "ceramic-coating", name: "Ceramic", title: "Ceramic coating", headline: "Easy to clean, for years", line: "Dirt and rain slide off paint, glass, wheels and seats.", summary: "Ceramic coating for paint, and coatings for glass, wheels, leather and fabric.", area: "Protect", home: "paint", family: "Ceramic", kinds: ["ceramic", "glass", "wheels", "leather", "fabric", "sealant", "top-up"],
    photo: { file: "sonet", alt: "Black Kia Sonet on the studio ramp after its ceramic coating", at: "50% 30%" }, time: COATING, job: "ertiga",
    steps: [{ name: "Wash and clay", line: "Everything that sits on the paint comes off." }, { name: "Polish", line: "A machine levels the fine scratches.", shot: "door-2" }, { name: "Coat", line: "Thin layers, panel by panel, levelled by hand." }, { name: "Leave it", line: "It hardens in the open air.", shot: "door-3" }] },
  { slug: "paint-protection-coating", name: "PPC", title: "Paint protection coating", headline: "A thicker coat for your paint", line: "One clear layer, thicker than ceramic. Film still stops stones better.", summary: "One clear layer on the paint, thicker than a ceramic coating.", area: "Protect", home: "paint", family: "PPC", kinds: ["ppc"],
    photo: { file: "porsche-out", alt: "Deep blue Porsche paint around the tail light with the AutoDeck sign reflected in it", at: "50% 30%" }, time: COATING, job: "porsche",
    steps: [{ name: "Wash and clay", line: "Everything that sits on the paint comes off." }, { name: "Polish", line: "The scratches go first. The coat locks in what is under it.", shot: "door-1" }, { name: "One thick layer", line: "Clear, and thicker than ceramic." }, { name: "Leave it", line: "It hardens in the open air." }] },
  { slug: "sprayed-film", name: "PPS", title: "Sprayed paint protection film", headline: "A clear skin, sprayed on", line: "It follows every curve, and it can peel off again.", summary: "A clear film sprayed over the paint, with no cut edges.", area: "Protect", home: "paint", family: "PPS", kinds: ["sprayed-film"],
    photo: { file: "spray", alt: "A spray gun held over dark car panels", at: "50% 45%" }, time: FILM,
    steps: [{ name: "Wash and clay", line: "The film needs perfectly clean paint." }, { name: "Cover", line: "Glass, lights and rubber are masked." }, { name: "Spray", line: "Thin, even passes over every curve." }, { name: "Dry", line: "It sets into one clear skin." }] },
  { slug: "paint-protection", name: "PPF", title: "Paint protection film", headline: "Let the film take the hit", line: "A clear layer takes the stone chips, so your paint does not.", summary: "Clear film, a coating for film, and underbody coating.", area: "Protect", home: "paint", family: "PPF", kinds: ["film", "film-coating", "underbody"],
    photo: { file: "film", alt: "White Volkswagen Virtus beside a box of paint protection film", at: "64% 40%" }, time: FILM, job: "roof",
    steps: [{ name: "Clean and correct", line: "Film locks in what is under it.", shot: "door-1" }, { name: "Cut", line: "Shaped for your car." }, { name: "Lay", line: "Wet, stretched and pressed down by hand." }, { name: "Check the edges", line: "Wrapped where they can be." }] },
  { slug: "detailing", name: "Detailing", title: "Car detailing", headline: "Like new inside again", line: "Seats, belts, vents, lights and trim, cleaned one by one.", summary: "Inside and outside detailing, headlights, trim and tyres.", area: "Detail", home: "detailing", kinds: ["full-detail", "inside", "lights", "trim", "tyres"],
    photo: { file: "cabin", alt: "Clean dashboard, dial and air vents inside a Porsche", at: "50% 60%" }, time: "About 4 hours for inside and out.",
    steps: [{ name: "Dust out", line: "Vents, seams and carpets first." }, { name: "Clean", line: "Each material gets its own cleaner." }, { name: "Shine", line: "Paint, lights and trim outside.", shot: "door-2" }, { name: "Check", line: "In good light, before we call you.", shot: "door-3" }] },
  { slug: "washing", name: "Washing", title: "Car wash", headline: "Clean, the careful way", line: "Foam first, then soft hands. Every wash includes a vacuum.", summary: "Foam and vacuum, with wax or a sealant if you like.", area: "Wash", home: "washing", kinds: ["wash"],
    photo: { file: "foam", alt: "Mercedes covered in foam under the AutoDeck sign, in the evening sun", at: "50% 45%" },
    steps: [{ name: "Rinse", line: "Water carries the dust away first." }, { name: "Foam", line: "It loosens what is stuck.", shot: "wash" }, { name: "Soft hands", line: "Top to bottom, wheels last." }, { name: "Dry and vacuum", line: "Clean towels outside, a vacuum inside." }] },
  { slug: "garage", name: "Repair", title: "Car repair and service", headline: "Know before it breaks", line: "We check, you see the price, and work starts after your yes.", summary: "Checks, battery, AC and wheels. You say yes before any work.", area: "Repair", home: "garage", kinds: ["repair"],
    photo: { file: "garage", alt: "The lit garage sign with two cars inside", at: "42% 40%" }, job: "service",
    asks: [{ name: "Something feels wrong", line: "Tell us what you hear or see. We check it." }, { name: "Regular service", line: "Oil, filters and a full look over." }, { name: "Battery and AC", line: "Checked and fixed in our own garage." }, { name: "Wheels", line: "Checked and fixed here too." }],
    steps: [{ name: "We look", line: "The garage checks the car and takes photos." }, { name: "You see the price", line: "The whole list, before any work." }, { name: "You say yes", line: "Or no. Nothing starts without you." }, { name: "We fix it", line: "And show you what came out.", shot: "oil-old" }] },
  { slug: "modifications", name: "Modifications", title: "Colour film, wraps and sun film", headline: "See it in a new colour", line: "Film and wraps can come off again. Your paint stays as it is.", summary: "Colour film, vinyl wraps, sun film and accessories.", area: "Modify", home: "modifications", kinds: ["colour-film", "wrap", "tint", "other"],
    photo: { file: "carbon", alt: "Carbon fibre film being smoothed by hand on to the boot of a black BMW, inside the studio", at: "50% 60%" }, time: "After window film, keep the windows up for 5 days.", job: "calipers",
    steps: [{ name: "Pick", line: "The colour, the finish and the parts of the car." }, { name: "Clean", line: "Dust under film shows, so it goes first." }, { name: "Lay", line: "Heat, hands and patience.", shot: "wrap" }, { name: "Finish", line: "Edges tucked, parts back on." }] },
];
export const pagesOf = (area: Area): ServicePage[] => SERVICE_PAGES.filter((p) => p.area === area);
/** Kinds a visitor can choose. "Other" has no words of its own. */
export const kindsOf = (p: ServicePage): ServiceKind[] => p.kinds.filter((k) => k !== "other");
