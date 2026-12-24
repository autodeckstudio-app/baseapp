import { displayBrand } from "./display-labels";
import { detailZones, garageZones, inHome, protection, tierPicks, type Home, type MenuService, type Tier } from "./model";

/** One filter chip and one section on a service area page. */
export interface AreaGroup { id: string; label: string; families: string[]; services: MenuService[]; note?: string }
export type Paint = keyof typeof protection;

/** What each area page is called and the one line under it. */
export const areaTitles: Record<Home, { title: string; line: string }> = {
  washing: { title: "Wash and care", line: "From a quick foam wash to a full inside-out clean." },
  paint: { title: "Protection", line: "Keep the paint you love." },
  detailing: { title: "Detailing", line: "Glass, wheels, leather and trim, brought back." },
  garage: { title: "Garage", line: "Checks and repairs. You approve the price before any work." },
  modifications: { title: "Modifications", line: "Tint, colour film and wraps, fitted in the studio." },
};
export const paintTitles: Record<Paint, string> = { Ceramic: "Ceramic coating", PPF: "Paint protection film", PPS: "Sprayed-on film" };

const plan: Record<Home, Array<Omit<AreaGroup, "services">>> = {
  washing: [
    { id: "exterior", label: "Exterior", families: ["Exterior wash"] },
    { id: "interior", label: "Interior", families: ["Interior cleaning"] },
    { id: "complete", label: "Inside and out", families: ["Complete wash"] },
  ],
  paint: (Object.keys(protection) as Paint[]).map((p) => ({ id: p, label: p, families: [p] })),
  detailing: detailZones.map(({ id, label, families }) => ({ id, label, families })),
  garage: garageZones.map(({ id, label, families }) => ({ id, label, families })),
  modifications: [
    { id: "colour", label: "Colour PPF", families: ["Colour PPF"], note: "A full colour change must be updated on your RC. The film can be removed later. Repainted panels are checked first." },
    { id: "wraps", label: "Wraps", families: ["Wraps"] },
    { id: "tint", label: "Window tint", families: ["Window tint"] },
  ],
};

/** The sections of an area, only those with something to book. A family the menu adds later lands in "More", never lost. */
export function areaGroups(all: MenuService[], home: Home): AreaGroup[] {
  const rows = inHome(all, home), known = plan[home].flatMap((g) => g.families);
  const rest = rows.filter((s) => !known.includes(s.customerMenu.family));
  return [
    ...plan[home].map((g) => ({ ...g, services: g.families.flatMap((f) => rows.filter((s) => s.customerMenu.family === f)) })),
    { id: "more", label: "More", families: [...new Set(rest.map((s) => s.customerMenu.family))], services: rest },
  ].filter((g) => g.services.length);
}

export const groupFor = (groups: AreaGroup[], family: string | undefined) => (family ? groups.find((g) => g.families.includes(family)) ?? null : null);

/** The labels Essential, Our pick and Premium, only where the studio's own menu has a clear ladder. */
export function ladder(services: MenuService[]): Map<string, Tier> {
  const byFamily = new Map<string, MenuService[]>();
  for (const s of services) byFamily.set(s.customerMenu.family, [...(byFamily.get(s.customerMenu.family) ?? []), s]);
  return new Map([...byFamily.values()].flatMap(tierPicks).map((p) => [p.service.id, p.tier]));
}

/** Protection has too many products for one list: three picks first, then one brand at a time. */
export const brandsOf = (services: MenuService[]) => [...new Set(services.map(displayBrand))];
