// The addresses people and search engines already know. Each one answers for a few kinds of work.
import type { ServiceKind } from "../../../../packages/core/src/service-map";
import type { ServiceHomeKey } from "../../../../packages/core/src/service-homes";
import type { CarView } from "../lib/pictures";

export interface ServicePage { slug: string; name: string; title: string; headline: string; line: string; summary: string; /** Said instead of the kind when an area has only one. */ all?: string; home: ServiceHomeKey; family?: string; picture: CarView; kinds: ServiceKind[]; }
export const SERVICE_PAGES: ServicePage[] = [
  { slug: "paint-protection", name: "Paint film", title: "Paint protection film", headline: "Let the film take the hit", line: "A clear layer takes the stone chips, so your paint does not.", summary: "Clear film, sprayed film and underbody coating.", home: "paint", family: "PPF", picture: "glass", kinds: ["film", "sprayed-film", "film-coating", "underbody"] },
  { slug: "ceramic-coating", name: "Coating", title: "Ceramic coating", headline: "Easy to clean, for years", line: "Dirt and rain slide off paint, glass, wheels and seats.", summary: "Ceramic coating for paint, and coatings for glass, wheels, leather and fabric.", home: "paint", family: "Ceramic", picture: "paint", kinds: ["ceramic", "glass", "wheels", "leather", "fabric", "sealant", "top-up"] },
  { slug: "paint-protection-coating", name: "PPC", title: "Paint protection coating", headline: "A thicker coat for your paint", line: "One clear layer, thicker than ceramic. Film still stops stones better.", all: "PPC, full car", summary: "One clear layer on the paint, thicker than a ceramic coating.", home: "paint", family: "PPC", picture: "front", kinds: ["ppc"] },
  { slug: "detailing", name: "Detailing", title: "Car detailing", headline: "Like new inside again", line: "Seats, belts, vents, lights and trim, cleaned one by one.", summary: "Inside and outside detailing, headlights, trim and tyres.", home: "detailing", picture: "cabin", kinds: ["full-detail", "inside", "lights", "trim", "tyres"] },
  { slug: "washing", name: "Washing", title: "Car wash", headline: "Clean, the careful way", line: "Foam first, then soft hands. Every wash includes a vacuum.", all: "Every wash", summary: "Foam and vacuum, with wax or a sealant if you like.", home: "washing", picture: "front", kinds: ["wash"] },
  { slug: "garage", name: "Repair", title: "Car repair and service", headline: "Know before it breaks", line: "We check, you see the price, and work starts after your yes.", all: "Every check and repair", summary: "Checks, battery, AC and wheels. You say yes before any work.", home: "garage", picture: "wheel", kinds: ["repair"] },
  { slug: "modifications", name: "Modifications", title: "Colour film, wraps and sun film", headline: "See it in a new colour", line: "Pick a colour and look. Film and wraps can come off again.", summary: "Colour film, vinyl wraps, sun film and accessories.", home: "modifications", picture: "hero", kinds: ["colour-film", "wrap", "tint", "other"] },
];
export const pageOfKind = (kind: ServiceKind): ServicePage => SERVICE_PAGES.find((p) => p.kinds.includes(kind)) ?? SERVICE_PAGES[0]!;
export const kindLink = (kind: ServiceKind): string => `/services/${pageOfKind(kind).slug}#${kind}`;
