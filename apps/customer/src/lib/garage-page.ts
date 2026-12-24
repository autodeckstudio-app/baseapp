// Check-ups: what the customer can point at, and the note the garage team reads.
import type { Service } from "@autodeck/core";

export const CHECKUP_SYMPTOMS = ["Brakes", "Noise", "AC", "Battery", "Warning light", "Steering", "Engine", "Not sure"] as const;

const isGarage = (s: Service) => s.active && s.category === "garage";

/** The check-up is the fixed-price garage inspection. */
export function checkupService(services: Service[]): Service | null {
  return services.filter(isGarage).find((s) => !s.priceOnRequest && /inspection|check-?up/i.test(s.name)) ?? null;
}

/** The note the studio sees on the job: what the customer picked and wrote. */
export function checkupNote(picked: readonly string[], text: string): string {
  const parts = [picked.length ? `Check-up: ${picked.join(", ")}.` : "", text.trim()].filter(Boolean);
  return parts.join(" ").slice(0, 500);
}
