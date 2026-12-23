// Home's care rings and headline. Built only from the car's own delivered
// visits and warranties: nothing is guessed when a record is missing.
import { finishedAt, type DueService, type FinishedJob } from "./care-due";

const DAY = 86_400_000;
export type CareRing = { key: "shine" | "protection" | "health"; label: string; /** 0 to 1, or null for an empty ring. */ value: number | null; detail: string; tone: "accent" | "good" | "muted" };
export type CareWarranty = { endDate: string | null; revokedAt: string | null };

function lastOf(jobs: FinishedJob[], services: Record<string, DueService>, match: (s: DueService) => boolean): Date | null {
  let best: Date | null = null;
  for (const j of jobs) {
    const s = services[j.serviceId];
    const d = finishedAt(j);
    if (s && d && match(s) && (!best || d > best)) best = d;
  }
  return best;
}
const ago = (days: number) => (days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`);
const clamp = (n: number) => Math.max(0, Math.min(1, n));

export function careRings(jobs: FinishedJob[], services: Record<string, DueService>, warranties: CareWarranty[], now = Date.now()): CareRing[] {
  const wash = lastOf(jobs, services, (s) => s.category === "washing");
  const washDays = wash ? Math.floor((now - wash.getTime()) / DAY) : null;
  const shine: CareRing = washDays === null
    ? { key: "shine", label: "Shine", value: null, detail: "No wash yet", tone: "muted" }
    : { key: "shine", label: "Shine", value: clamp(1 - washDays / 30), detail: `Washed ${ago(washDays)}`, tone: "accent" };

  const covered = warranties.some((w) => !w.revokedAt && (!w.endDate || new Date(w.endDate).getTime() >= now))
    || lastOf(jobs, services, (s) => s.category === "ppf" || s.category === "ceramic") !== null;
  const protection: CareRing = covered
    ? { key: "protection", label: "Protection", value: 1, detail: "Paint protected", tone: "good" }
    : { key: "protection", label: "Protection", value: null, detail: "Paint not protected", tone: "muted" };

  const check = lastOf(jobs, services, (s) => s.category === "inspection" || s.category === "garage");
  let health: CareRing = { key: "health", label: "Health", value: null, detail: "No check-up yet", tone: "muted" };
  if (check) {
    const left = Math.ceil((check.getTime() + 180 * DAY - now) / DAY);
    const months = Math.round(left / 30);
    health = { key: "health", label: "Health", value: clamp(left / 180), detail: left <= 0 ? "Check-up due" : months >= 1 ? `Check-up in ${months} month${months === 1 ? "" : "s"}` : `Check-up in ${left} day${left === 1 ? "" : "s"}`, tone: left <= 0 ? "accent" : "good" };
  }
  return [shine, protection, health];
}

/** Longest headline that still fits one line on a 360px phone. */
export const HEADLINE_MAX = 19;

/** Home's one big line, always short enough for one line, so the car's name stays on its card below.
 *  A live event wins, then what the car is due for. `t` puts it in the app language. */
export function homeHeadline(p: { model: string | null; eventKicker: string | null; needTitle: string | null }, t: (s: string) => string = (x) => x): string {
  switch (p.eventKicker) {
    case "Needs your OK": return t("We need your OK");
    case "Payment due": return t("Your bill is ready");
    case "Still to pay": return t("One visit to pay");
    case "Live now": return t("Your car is with us");
    case "Next visit": return t("See you soon");
  }
  if (!p.model) return t("Add your car");
  if (p.needTitle) {
    const what = p.needTitle.replace(/ due$/i, "").toLowerCase();
    const line = `Time for ${/^[aeiou]/.test(what) ? "an" : "a"} ${what}`;
    return line.length <= HEADLINE_MAX ? line : t("Care is due");
  }
  return t("In good hands");
}

/** "Book a wash · ₹900". Drops a "From" price to lower case so the line reads as one. */
export function bookLabel(name: string, category: string, price: string | null): string {
  const what = category === "washing" ? "a wash" : name;
  const p = price && price !== "Quote on request" ? price.replace(/^From /, "from ") : null;
  return p ? `Book ${what} · ${p}` : `Book ${what}`;
}
