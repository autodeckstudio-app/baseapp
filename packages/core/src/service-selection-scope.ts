import { samePlace } from "./service-map.js";
import type { Service } from "./types/service.js";

/** Why these services are a choice and not a visit, in plain words, or null. One choice per place on the car
 *  (service-map.ts), so a product added in Admin follows the same rule. Ceramic together with film is allowed. */
export function selectionScopeIssue(services: readonly (Pick<Service, "name" | "category" | "customerMenu" | "description"> & { id?: string })[]): string | null {
  const place = samePlace(services);
  if (place) return place.text;
  // Washing scopes share wash and vacuum work: never charge two full packages, or guess a price for the unique steps.
  const washes = services.filter((s) => s.category === "washing");
  const vacuum = (s: { description: string }) => /\bvacuum\b|interior deep clean/i.test(s.description);
  for (const [i, a] of washes.entries()) for (const b of washes.slice(i + 1))
    if (vacuum(a) && vacuum(b)) return `${a.name} and ${b.name} both include interior cleaning work. Choose one package or ask the studio to agree the combined scope before booking.`;
  return null;
}
