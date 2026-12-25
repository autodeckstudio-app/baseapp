// "Its story" on My cars: what was done, where the car is now, and what comes next, as one line.
// Pure. Every point comes from a delivered visit, a paper, a warranty or the Club plan; nothing is invented.
import { serviceKind, type Service } from "@autodeck/core";
import type { FloatingObjectName } from "../ui/FloatingObject";
import { finishedAt, type FinishedJob } from "./care-due";
import { kindWords } from "./services-area";
import type { TimelineItem } from "./car-timeline";
import type { ComingUpRow } from "./my-cars";

export type LinePoint = { key: string; object: FloatingObjectName; title: string; when: string; state: "did" | "now" | "next" };
export type LineService = { name: string; category: string };
const PAST = 3, NEXT = 5;

const short = (at: number) => new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const kindOfWork = (s: LineService) => kindWords(serviceKind(s as Pick<Service, "name" | "category"> as Service));
/** Two short words at most, so a point stays as wide as its picture. */
const SHORT: Record<string, string> = { "Full-car film": "Film", "Sprayed film": "Film", "Ceramic coating": "Coating", "Paint protection coating": "PPC", "Inside & Out Detail": "Detail", "Interior Deep Clean": "Interior", "Coating top-up": "Top-up" };
export const shortWork = (s: LineService): string => { const name = kindOfWork(s).name; return SHORT[name] ?? (name === "Service" ? s.name : name); };

export function carLine(i: {
  jobs: Array<FinishedJob & { id: string; lines?: ReadonlyArray<{ name: string }> | null | undefined }>;
  services: Record<string, LineService>;
  /** Named by the live visit: "At the studio" or "Drying outside". */
  live: string | null;
  care: TimelineItem[];
  dates: ComingUpRow[];
  now?: number;
}): LinePoint[] {
  const now = i.now ?? Date.now();
  const done = i.jobs.flatMap((j) => { const at = finishedAt(j)?.getTime(), known = i.services[j.serviceId], line = j.lines?.[0]?.name, s = known ?? (line ? { name: line, category: "" } : undefined); return at && s ? [{ key: j.id, at, s }] : []; }).sort((a, b) => a.at - b.at).slice(-PAST);
  const next = [
    ...i.care.map((c) => ({ key: c.key, at: c.at, title: c.title, object: (/wash/i.test(c.title) ? "wash" : /check|service/i.test(c.title) ? "tools" : /interior|detail/i.test(c.title) ? "surface" : "ceramic") as FloatingObjectName })),
    ...i.dates.map((d) => ({ key: d.key, at: d.at, title: d.title.replace(/ (renews|ends)$/, ""), object: (d.kind === "club" ? "club" : "document") as FloatingObjectName })),
  ].sort((a, b) => a.at - b.at).slice(0, NEXT);
  if (!done.length && !next.length && !i.live) return [];
  return [
    ...done.map((d): LinePoint => ({ key: d.key, object: kindOfWork(d.s).object, title: shortWork(d.s), when: short(d.at), state: "did" })),
    { key: "now", object: "garage", title: i.live ?? "Today", when: i.live ? "Now" : short(now), state: "now" },
    ...next.map((n): LinePoint => ({ key: n.key, object: n.object, title: n.title, when: n.at <= now ? "Due now" : short(n.at), state: "next" })),
  ];
}
