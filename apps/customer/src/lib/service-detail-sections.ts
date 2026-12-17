import type { Service } from "@autodeck/core";
import { servicePlacement } from "./services-navigation";

type Item = Pick<Service, "id" | "name" | "category" | "description" | "customerMenu" | "active" | "basePrice"> & Partial<Pick<Service, "priceOnRequest" | "brand" | "warrantyLabel">>;

const placeOf = (s: Item) => servicePlacement(s as Service);

/** Other choices in the same area and family (and brand, for a branded product) as this service, this one included, in menu order. One option means no choice to show. */
export function serviceOptions<T extends Item>(all: readonly T[], s: T): T[] {
  const here = placeOf(s);
  if (!here) return [s];
  const branded = !!s.brand && s.brand !== "Standard" && s.brand !== "Add-ons";
  // A branded product is chosen against its own brand's range; unbranded work against its family.
  const same = all.filter((x) => x.active !== false && placeOf(x)?.home === here.home && (placeOf(x)?.family ?? "") === here.family && (!branded || x.brand === s.brand));
  return same.some((x) => x.id === s.id) ? same : [s, ...same];
}

/** One service from each other family in the same area: the lowest listed price that is not a quote. Up to four. */
export function serviceNeighbours<T extends Item>(all: readonly T[], s: T, max = 4): T[] {
  const here = placeOf(s);
  if (!here) return [];
  const best = new Map<string, T>();
  for (const x of all) {
    const p = placeOf(x);
    if (x.active === false || x.id === s.id || !p || p.home !== here.home || p.family === here.family || x.priceOnRequest === true || !(x.basePrice > 0)) continue;
    const cur = best.get(p.family);
    if (!cur || x.basePrice < cur.basePrice) best.set(p.family, x);
  }
  return [...best.values()].slice(0, max);
}

/** The facts strip: only what the service record states. No duration (owner rule, 12 Nov) and no invented ratings. */
export function serviceFacts(s: Item, options: number): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  if (s.warrantyLabel?.trim()) out.push({ value: s.warrantyLabel.trim(), label: "Listed warranty" });
  if (s.brand && s.brand !== "Standard" && s.brand !== "Add-ons") out.push({ value: s.brand, label: "Product brand" });
  if (options > 1) out.push({ value: String(options), label: "Options" });
  return out;
}
