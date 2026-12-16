// Garage page (phase 4 design): the paid check-up first, then fixed-price
// garage jobs, then quotes. Everything comes from the live price list.
import type { Service } from "@autodeck/core";
import type { ServicesPath } from "./services-navigation";

export const CHECKUP_SYMPTOMS = ["Brakes", "Noise", "AC", "Battery", "Warning light", "Steering", "Engine", "Not sure"] as const;

const isGarage = (s: Service) => s.active && s.category === "garage";

/** The check-up is the fixed-price garage inspection. */
export function checkupService(services: Service[]): Service | null {
  return services.filter(isGarage).find((s) => !s.priceOnRequest && /inspection|check-?up/i.test(s.name)) ?? null;
}

/** Fixed-price garage jobs other than the check-up, in catalogue order. */
export function fixedGarageServices(services: Service[]): Service[] {
  const checkup = checkupService(services);
  return services.filter((s) => isGarage(s) && !s.priceOnRequest && s.id !== checkup?.id).slice(0, 6);
}

/** The note the studio sees on the job: what the customer picked and wrote. */
export function checkupNote(picked: readonly string[], text: string): string {
  const parts = [picked.length ? `Check-up: ${picked.join(", ")}.` : "", text.trim()].filter(Boolean);
  return parts.join(" ").slice(0, 500);
}

/** Tapping Garage on the Services landing opens the Garage page; the Garage tab
 * inside a category, and the page's "All garage services" link, still browse. */
export function openGarageHome(from: ServicesPath, next: ServicesPath): boolean {
  return !from.home && next.home === "garage" && !next.family && !next.brand;
}
