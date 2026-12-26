// The four ways AutoDeck protects paint, lightest to strongest. Every list of them, in every app, keeps this order.
import type { ProtectionCosmeticKind } from "./types/protection.js";
import { isPpc } from "./service-homes.js";
import { serviceKind, type MapService, type ServiceKind } from "./service-map.js";
import type { ServicePicture } from "./service-words.js";

export interface ProtectionLevel {
  key: ProtectionCosmeticKind;
  /** The short name staff and customers use. */
  name: string;
  long: string;
  headline: string;
  picture: ServicePicture;
  kind: ServiceKind;
  /** What goes with it on the same page. */
  more: readonly ServiceKind[];
  all: string;
  /** Plain answers to PROTECTION_ASKS, in that order. True for the kind of work, never a promise for one product. */
  says: readonly [string, string, string, string];
}
export const PROTECTION_ASKS = ["Stone chips", "Light scratches", "Easy to wash", "Comes off again"] as const;
export const PROTECTION_LEVELS: readonly ProtectionLevel[] = [
  { key: "ceramic", name: "Ceramic", long: "Ceramic coating", headline: "Easy to clean, for years", picture: "paint", kind: "ceramic", more: ["glass", "wheels", "leather", "fabric", "sealant", "top-up"], all: "Every ceramic coating", says: ["No", "Helps a little", "Easiest", "Polished off"] },
  { key: "ppc", name: "PPC", long: "Paint protection coating", headline: "A thicker coat for your paint", picture: "paint", kind: "ppc", more: ["glass", "wheels"], all: "Every PPC", says: ["Helps a little", "Takes some", "Easiest", "Hard to take off"] },
  { key: "pps", name: "PPS", long: "Sprayed film", headline: "A clear skin, sprayed on", picture: "front", kind: "sprayed-film", more: ["glass", "wheels", "underbody"], all: "Every sprayed film", says: ["Takes some", "Takes some", "Easier", "Peels off"] },
  { key: "ppf", name: "PPF", long: "Paint protection film", headline: "Let the film take the hit", picture: "front", kind: "film", more: ["film-coating", "underbody"], all: "Every film", says: ["Takes the hit", "Takes them", "Easier", "Peels off"] },
];
export const PAINT_PROTECTION: readonly ProtectionCosmeticKind[] = PROTECTION_LEVELS.map((l) => l.key);
export const isPaintProtection = (kind: unknown): kind is ProtectionCosmeticKind => PAINT_PROTECTION.some((k) => k === kind);
const LEVEL = Object.fromEntries(PROTECTION_LEVELS.map((l) => [l.key, l])) as Record<ProtectionCosmeticKind, ProtectionLevel>;
export const protectionLevel = (key: ProtectionCosmeticKind): ProtectionLevel => LEVEL[key];
/** Which of the four a service is, or null for everything else (glass, tint, colour film, a wash). */
export const levelOfService = (s: MapService): ProtectionLevel | null => { const kind = serviceKind(s); return PROTECTION_LEVELS.find((l) => l.kind === kind) ?? null; };
/** The level on a car's record. Records from before PPC and PPS had their own kind are told by their product name. */
export function levelOfRecord(p: { kind: string; provider?: string | null | undefined }): ProtectionLevel | null {
  if (!isPaintProtection(p.kind)) return null;
  if (p.kind === "ceramic" && isPpc(p.provider)) return LEVEL.ppc;
  if (p.kind === "ppf" && /\bpps\b/i.test(p.provider ?? "")) return LEVEL.pps;
  return LEVEL[p.kind];
}

// Under each protection comes the brand, and under the brand its products. The price belongs to the product.
/** PPS is AutoDeck's own, in-house brand. */
export const OUR_BRAND = "AutoDeck";
const UNNAMED = /^(standard|add-?ons|autodeck( care)?)?$/i;
/** Who makes it. Null when Office has not named a brand: we never guess that a product is ours. */
export function serviceBrand(s: MapService & { brand?: string | null | undefined }): string | null {
  const brand = (s.brand ?? "").trim();
  if (!UNNAMED.test(brand)) return brand;
  return /^autodeck$/i.test(brand) || serviceKind(s) === "sprayed-film" ? OUR_BRAND : null;
}
/** "Car Pro", "CarPro" and "car-pro" are one brand. */
export const sameBrand = (a: string | null | undefined, b: string | null | undefined): boolean => brandKey(a) === brandKey(b);
const brandKey = (brand: string | null | undefined): string => (brand ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export interface BrandGroup<S> { name: string | null; products: S[] }
/** The products under their brands. Brands and products keep the order they came in; products with no brand come last. */
export const brandsOf = <S extends MapService & { brand?: string | null | undefined }>(products: readonly S[]): BrandGroup<S>[] => groupByBrand(products, serviceBrand);
export function groupByBrand<S>(products: readonly S[], brandOf: (s: S) => string | null): BrandGroup<S>[] {
  const groups: BrandGroup<S>[] = [];
  for (const s of products) {
    const name = brandOf(s), group = groups.find((g) => sameBrand(g.name, name));
    if (group) group.products.push(s); else groups.push({ name, products: [s] });
  }
  return [...groups.filter((g) => g.name), ...groups.filter((g) => !g.name)];
}
