// The words every AutoDeck surface uses for its services: five areas, what each kind of work is for, and who it suits.
// The customer app and the website read the same lines, so the promise on autodeck.in is the one inside the app.
// No price, brand or warranty length here. Those come from the live menu.
import { serviceKind, type MapService, type ServiceKind } from "./service-map.js";
import type { ServiceHomeKey } from "./service-homes.js";

export type ServiceArea = "protect" | "detail" | "wash" | "repair" | "modifications";
export type ServiceWorry = "chips" | "dirt" | "heat";
/** Which close-up of the car goes with the words. */
export type ServicePicture = "front" | "paint" | "glass" | "wheel" | "cabin";

export const SERVICE_AREAS: ReadonlyArray<{ key: ServiceArea; name: string; home: ServiceHomeKey; headline: string; picture: ServicePicture }> = [
  { key: "protect", name: "Protect", home: "paint", headline: "Let the film take the hit", picture: "front" },
  { key: "detail", name: "Detail", home: "detailing", headline: "Like new inside again", picture: "cabin" },
  { key: "wash", name: "Wash", home: "washing", headline: "Clean, the careful way", picture: "wheel" },
  { key: "repair", name: "Repair", home: "garage", headline: "Know before it breaks", picture: "wheel" },
  { key: "modifications", name: "Modifications", home: "modifications", headline: "See it in a new colour", picture: "front" },
];
export const SERVICE_WORRIES: ReadonlyArray<{ key: ServiceWorry; name: string; headline: string; picture: ServicePicture; kinds: readonly ServiceKind[]; more: readonly ServiceKind[]; all: string }> = [
  { key: "chips", name: "Stone chips", headline: "Let the film take the hit", picture: "front", kinds: ["film", "sprayed-film"], more: ["film-coating", "underbody"], all: "Every film" },
  { key: "dirt", name: "Dirt", headline: "Easy to clean, for years", picture: "paint", kinds: ["ceramic"], more: ["glass", "wheels", "leather", "fabric", "sealant", "top-up"], all: "Every coating" },
  { key: "heat", name: "Heat", headline: "A cooler cabin", picture: "glass", kinds: ["tint"], more: ["leather", "fabric"], all: "Every sun film" },
];

type Group = "coat" | "thick" | "film" | "small" | "clean" | "wash" | "fix" | "look";
export interface ServiceWords { area: ServiceArea; /** Plain name, before any product name. */ name: string; /** One short reason. */ why: string; headline: string; picture: ServicePicture; group: Group }
export const SERVICE_WORDS: Readonly<Record<ServiceKind, ServiceWords>> = {
  film: { area: "protect", name: "Full-car film", why: "Takes the stone chips", headline: "Let the film take the hit", picture: "front", group: "film" },
  "sprayed-film": { area: "protect", name: "Sprayed film", why: "Follows every curve", headline: "A clear skin, sprayed on", picture: "front", group: "film" },
  ceramic: { area: "protect", name: "Ceramic coating", why: "Dirt rinses off", headline: "Easy to clean, for years", picture: "paint", group: "coat" },
  ppc: { area: "protect", name: "Paint protection coating", why: "Thicker than ceramic", headline: "A thicker coat for your paint", picture: "paint", group: "thick" },
  "film-coating": { area: "protect", name: "Film coating", why: "Keeps the film clean", headline: "Keep the film clean", picture: "front", group: "small" },
  sealant: { area: "protect", name: "Paint sealant", why: "Shine for less", headline: "Shine, for less", picture: "paint", group: "small" },
  "top-up": { area: "protect", name: "Coating top-up", why: "Refreshes the coating you have", headline: "Your coating, refreshed", picture: "paint", group: "small" },
  glass: { area: "protect", name: "Glass coating", why: "Rain rolls off", headline: "Rain rolls off", picture: "glass", group: "small" },
  wheels: { area: "protect", name: "Wheel coating", why: "Brake dust rinses off", headline: "Brake dust rinses off", picture: "wheel", group: "small" },
  leather: { area: "protect", name: "Leather coating", why: "Spills wipe off", headline: "Spills wipe off", picture: "cabin", group: "small" },
  fabric: { area: "protect", name: "Fabric coating", why: "Resists stains", headline: "Seats that resist stains", picture: "cabin", group: "small" },
  underbody: { area: "protect", name: "Underbody coating", why: "Guards the underside", headline: "Guard what you never see", picture: "wheel", group: "small" },
  "full-detail": { area: "detail", name: "Inside & Out Detail", why: "Inside and outside, one visit", headline: "Fresh inside and out", picture: "cabin", group: "clean" },
  inside: { area: "detail", name: "Interior Deep Clean", why: "Seats, belts, vents and dashboard", headline: "Like new inside again", picture: "cabin", group: "clean" },
  lights: { area: "detail", name: "Clear headlights", why: "Brighter at night", headline: "Clear lights again", picture: "front", group: "clean" },
  trim: { area: "detail", name: "Black trim", why: "Faded parts, dark again", headline: "Black trim, black again", picture: "wheel", group: "clean" },
  tyres: { area: "detail", name: "Tyres", why: "Dark, clean tyre sides", headline: "Tyres that look new", picture: "wheel", group: "clean" },
  wash: { area: "wash", name: "Wash", why: "Foam wash and vacuum", headline: "Clean, the careful way", picture: "wheel", group: "wash" },
  repair: { area: "repair", name: "Repair", why: "You say yes before any work", headline: "Know before it breaks", picture: "wheel", group: "fix" },
  "colour-film": { area: "modifications", name: "Colour film", why: "New colour, paint protected", headline: "See it in a new colour", picture: "front", group: "look" },
  wrap: { area: "modifications", name: "Vinyl wrap", why: "A new look you can undo", headline: "A new look", picture: "front", group: "look" },
  tint: { area: "modifications", name: "Sun film", why: "Less heat and glare", headline: "A cooler cabin", picture: "glass", group: "look" },
  other: { area: "modifications", name: "Service", why: "", headline: "Made for your car", picture: "front", group: "look" },
};
const FITS: Readonly<Record<Group, { yes: string; no: string }>> = {
  coat: { yes: "It parks outside, or you want easy washing", no: "Stone chips are the worry. That needs film." },
  thick: { yes: "You want a thicker layer than ceramic, without film", no: "You drive highways often. Film stops stones better." },
  film: { yes: "A new car, highways, or a colour you love", no: "You sell the car within a year" },
  small: { yes: "You want this part to stay clean longer", no: "The part is damaged. It needs repair first." },
  clean: { yes: "Family, pets, food, or a used car", no: "It only needs a dusting. Take a wash." },
  wash: { yes: "Every two to three weeks", no: "The paint feels rough. Ask us about polishing." },
  fix: { yes: "Something feels different, or a trip is near", no: "The car does not start. Call us first." },
  look: { yes: "You want a change you can undo", no: "The paint is peeling. It needs repair first." },
};

/** A quick vacuum is asked for with a wash, not with a deep clean. */
export const isQuickVacuum = (s: MapService): boolean => serviceKind(s) === "inside" && /vacuum/i.test(s.name);
export const serviceArea = (s: MapService): ServiceArea => (isQuickVacuum(s) ? "wash" : SERVICE_WORDS[serviceKind(s)].area);
export const kindFits = (kind: ServiceKind): { yes: string; no: string } => FITS[SERVICE_WORDS[kind].group];
export const serviceFits = (s: MapService): { yes: string; no: string } =>
  isQuickVacuum(s) ? { yes: "Dust, crumbs and a dull dashboard", no: "There are stains. Take the deep clean." } : kindFits(serviceKind(s));
