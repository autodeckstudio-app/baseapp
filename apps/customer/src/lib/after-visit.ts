// What to do once the car is home: care tips for the work done and when it is next due.
import { SERVICE_GUIDES, servicePlacement, type Service } from "@autodeck/core";
import { dueRule } from "./care-due";

/** The studio's own tips for the service when it has them, else the general ones for that kind of work. */
export function careTipsFor(service: Service): readonly string[] {
  const own = (service.careTips ?? []).filter((t) => t.trim());
  if (own.length) return own;
  return SERVICE_GUIDES[servicePlacement(service)?.home as keyof typeof SERVICE_GUIDES]?.care ?? [];
}

export function nextStepFor(service: Service, doneAt: number): string | null {
  const rule = dueRule(service);
  if (!rule) return null;
  const when = new Date(doneAt + rule.days * 86_400_000).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  return `${rule.label} around ${when}`;
}
