// What a change would do to a service, in plain words. Pure.
import type { Service } from "@autodeck/core";
import type { ServicePayload } from "../experience/services-draft";
import { formatPaise } from "./format";

/** The same facts in the same words, however the fields are ordered. */
export const canonical = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x)) ?? "";

const WORD: Record<string, string> = {
  name: "Name", brand: "Brand", description: "What is included", category: "Kind", estimatedDurationMinutes: "Time", requiredBayType: "Bay", vehicleCategoryPricing: "Bigger cars", warrantyLabel: "Warranty", warrantyDurationValue: "Warranty",
  warrantyDurationUnit: "Warranty", careTips: "Care tips", imageUrl: "Photo", customerMenu: "Place on the menu", displayOrder: "Place in the list", priceFrom: "How the price shows", priceOnRequest: "How the price shows", priceEstimate: "How the price shows",
  coverageLevel: "Film covers", membershipWashEligible: "Club wash", standaloneExteriorWash: "Wash rules", includesExteriorWash: "Wash rules", internalRating: "Staff rating",
};
const empty = (v: unknown): boolean => v === undefined || v === null || v === "" || v === false || (Array.isArray(v) && !v.length);

/** "Price ₹75,000 to ₹80,000, Photo". Empty when the menu already says all of it. */
export function changeWords(payload: ServicePayload & { active?: boolean }, now: Service | undefined): string {
  if (!now) return `New, ${formatPaise(payload.basePrice)}`;
  const was = now as unknown as Record<string, unknown>;
  const words = Object.entries(payload).filter(([k, v]) => !(empty(v) && empty(was[k])) && canonical(v) !== canonical(was[k])).map(([k, v]) =>
    k === "basePrice" ? `Price ${formatPaise(now.basePrice)} to ${formatPaise(v as number)}` : k === "active" ? (v ? "Back on the menu" : "Off the menu") : WORD[k] ?? "");
  return [...new Set(words.filter(Boolean))].join(", ");
}
