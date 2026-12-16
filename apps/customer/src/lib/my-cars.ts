// My cars: what each car card and the "Coming up" list show. Built only from the
// customer's own delivered visits, papers and Club plan; nothing is guessed.
import { careRings } from "./home-care";
import { finishedAt, type DueService, type FinishedJob } from "./care-due";
import { dueChip } from "./garage-due";
import { liveJobForCar } from "./garage-live";

const DAY = 86_400_000;
export type CarJob = FinishedJob & { vehicleId?: string };
export type CarStat = { value: string; label: string; tone: "plain" | "good" | "accent" | "muted" };
export type CarNext = { text: string; tone: "accent" | "good"; action: "Book" | "Follow" };

/** The newest protection the car got at the studio: ceramic or PPF. */
function protectionOf(jobs: CarJob[], services: Record<string, DueService>): string | null {
  let best: { at: number; label: string } | null = null;
  for (const j of jobs) {
    const s = services[j.serviceId];
    const at = finishedAt(j)?.getTime();
    if (!s || !at) continue;
    const label = s.category === "ppf" ? "PPF" : s.category === "ceramic" || s.category === "coating" ? "Ceramic" : null;
    if (label && (!best || at > best.at)) best = { at, label };
  }
  return best?.label ?? null;
}

/** Three numbers under the car photo: protection, visits, health. */
export function carStats(jobs: CarJob[], services: Record<string, DueService>, now = Date.now()): CarStat[] {
  const prot = protectionOf(jobs, services);
  const visits = jobs.filter((j) => finishedAt(j) !== null).length;
  const health = careRings(jobs, services, [], now)[2] ?? { value: null, tone: "muted" };
  return [
    prot ? { value: prot, label: "Protection", tone: "plain" } : { value: "None", label: "Protection", tone: "muted" },
    { value: String(visits), label: visits === 1 ? "Visit" : "Visits", tone: "plain" },
    health.value === null
      ? { value: "Not yet", label: "Check-up", tone: "muted" }
      : health.tone === "accent" ? { value: "Due", label: "Check-up", tone: "accent" } : { value: "Good", label: "Health", tone: "good" },
  ];
}

/** The one line at the foot of a car card: at the studio now, what is due, or all good. */
export function carNext(allJobs: Array<CarJob & { id: string }>, vehicleId: string, services: Record<string, DueService>, now = Date.now()): CarNext {
  if (liveJobForCar(allJobs, vehicleId)) return { text: "At the studio now", tone: "good", action: "Follow" };
  const due = dueChip(allJobs, vehicleId, services, now);
  return due ? { text: due, tone: "accent", action: "Book" } : { text: "Nothing due right now", tone: "good", action: "Book" };
}

export type ComingUpRow = { key: string; day: string; month: string; title: string; detail: string; at: number; kind: "paper" | "club"; vehicleId?: string | undefined };
const PAPER: Record<string, string> = { INSURANCE: "Insurance renews", PUC: "PUC ends", FASTAG: "FASTag ends", RC: "RC ends" };

/** Dates within the next 90 days, soonest first, at most three. Expired or past dates are left out. */
export function comingUp(p: {
  cars: Array<{ id: string; name: string }>;
  papers: Array<{ id: string; vehicleId: string; kind: string; expiresOn: string | null; status: string; supersededAt?: string | null }>;
  club: { name: string; endDate: string | null } | null;
  now?: number;
}): ComingUpRow[] {
  const now = p.now ?? Date.now();
  const rows: ComingUpRow[] = [];
  const add = (key: string, iso: string, title: string, detail: string, kind: ComingUpRow["kind"], vehicleId?: string) => {
    const at = new Date(`${iso.slice(0, 10)}T00:00:00+05:30`).getTime();
    if (!Number.isFinite(at) || at < now - DAY || at > now + 90 * DAY) return;
    const d = new Date(at);
    rows.push({ key, at, kind, vehicleId, title, detail, day: d.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" }), month: d.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" }) });
  };
  const names = Object.fromEntries(p.cars.map((c) => [c.id, c.name]));
  const seen = new Set<string>();
  for (const x of p.papers) {
    if (seen.has(x.id)) continue;
    seen.add(x.id);
    const title = PAPER[x.kind];
    if (!title || !x.expiresOn || x.supersededAt || x.status === "REJECTED" || !names[x.vehicleId]) continue;
    add(`paper-${x.id}`, x.expiresOn, title, names[x.vehicleId] ?? "Your car", "paper", x.vehicleId);
  }
  if (p.club?.endDate) add("club", p.club.endDate, "Club renews", p.club.name, "club");
  return rows.sort((a, b) => a.at - b.at).slice(0, 3);
}

/** Car page tabs, in design order. */
export const CAR_TABS = ["overview", "protection", "papers", "history"] as const;
export type CarTab = (typeof CAR_TABS)[number];

/** Reads the `tab` route param. Older links said "documents" for Papers and "upcoming" for Overview. */
export function carTabFromParam(raw: string | string[] | undefined): CarTab {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v === "documents") return "papers";
  if (v === "upcoming") return "overview";
  return (CAR_TABS as readonly string[]).includes(v ?? "") ? (v as CarTab) : "overview";
}
