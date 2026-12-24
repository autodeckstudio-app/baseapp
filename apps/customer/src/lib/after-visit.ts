// What to do once the car is home: what must wait and until when, care tips for all the work done, and when it is next due.
import { SERVICE_GUIDES, serviceKind, servicePlacement, visitWaits, type Service, type VisitWait } from "@autodeck/core";
import { dueRule } from "./care-due";

const DAY = 86_400_000;
const isTint = (x: string) => /window/i.test(x);
/** The studio's own tips for the service when it has them, else the general ones for that kind of work. */
export function careTipsFor(service: Service): readonly string[] {
  const own = (service.careTips ?? []).filter((t) => t.trim());
  if (own.length) return own;
  const home = servicePlacement(service)?.home, tips = SERVICE_GUIDES[home as keyof typeof SERVICE_GUIDES]?.care ?? [];
  // Window film, wraps and fittings share one list: each gets only its own lines.
  if (home !== "modifications") return tips;
  const kind = serviceKind(service);
  return tips.filter((x) => (kind === "tint" ? isTint(x) || /bubbles/i.test(x) : (kind === "wrap" || kind === "colour-film") && !isTint(x)));
}

/** Tips for the whole visit, a few from each service in turn, each once. A known wait replaces "ask when". */
export function visitTips(services: readonly Service[], most = 3): string[] {
  const waits = visitWaits(services).map((w) => w.kind);
  const lists = services.map((s) => careTipsFor(s).filter((x) => !(waits.includes("wash") && /first wash|^no wash/i.test(x)) && !(waits.includes("windows") && /roll down/i.test(x))));
  const out = new Set<string>();
  for (let i = 0; i < 12; i++) for (const l of lists) if (l[i] && out.size < most) out.add(l[i]!);
  return [...out];
}

export interface OpenWait extends VisitWait { title: string; sub: string }
/** What the car still has to wait for today, with the day it ends. The count starts the day the work was done, India time. */
export function openWaits(services: readonly Service[], doneAt: number, now = Date.now()): OpenWait[] {
  const day = (ms: number) => Math.floor((ms + 330 * 60_000) / DAY);
  return visitWaits(services).filter((w) => day(now) < day(doneAt) + w.days).map((w) => {
    const until = new Date(doneAt + w.days * DAY).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).replace(",", "");
    return { ...w, title: w.kind === "wash" ? `No wash until ${until}` : `Windows up until ${until}`, sub: w.kind === "wash" ? "The new layer is still setting" : "The film is still drying" };
  });
}

export function nextStepFor(service: Service, doneAt: number): string | null {
  const rule = dueRule(service);
  if (!rule) return null;
  const when = new Date(doneAt + rule.days * DAY).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  return `${rule.label} around ${when}`;
}
/** The soonest next step of the visit. */
export function visitNextStep(services: readonly Service[], doneAt: number): string | null {
  const first = services.filter((s) => dueRule(s)).sort((a, b) => dueRule(a)!.days - dueRule(b)!.days)[0];
  return first ? nextStepFor(first, doneAt) : null;
}

/** The longest open wait for a car, over its finished visits: one line of each sort. */
export function carWaits(visits: readonly { services: readonly Service[]; doneAt: string | null }[], now = Date.now()): OpenWait[] {
  const all = visits.flatMap((v) => { const t = v.doneAt ? Date.parse(v.doneAt) : NaN; return Number.isFinite(t) ? openWaits(v.services, t, now).map((w) => ({ w, end: t + w.days * DAY })) : []; }).sort((a, b) => b.end - a.end);
  return (["wash", "windows"] as const).flatMap((kind) => all.find((x) => x.w.kind === kind)?.w ?? []);
}
