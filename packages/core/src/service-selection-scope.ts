import { samePlace } from "./service-map.js";
import type { Service } from "./types/service.js";

/** Why these services are a choice and not a visit, in plain words, or null. One choice per place on the car
 *  (service-map.ts), so a product added in Admin follows the same rule. Ceramic together with film is allowed. */
export function selectionScopeIssue(services: readonly (Pick<Service, "name" | "category" | "customerMenu" | "description"> & { id?: string })[]): string | null {
  const place = samePlace(services);
  if (place) return place.text;
  // Every wash already vacuums the inside, so Vacuum & Polish is not added to one (owner, 24 Dec 2026: "It doesnt make
  // sense"). The same goes for two washes: the shared work is never charged twice.
  const washes = services.filter((s) => s.category === "washing");
  const vacuum = (s: { description: string }) => /\bvacuum\b|interior deep clean/i.test(s.description);
  for (const [i, a] of washes.entries()) for (const b of washes.slice(i + 1))
    if (vacuum(a) && vacuum(b)) return `${a.name} and ${b.name} both include vacuuming. Choose one, so you never pay for it twice.`;
  return null;
}
