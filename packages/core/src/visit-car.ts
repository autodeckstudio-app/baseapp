// One car is one row. Services accepted together are separate jobs in one shared visit; on a board, a list or a
// bay plan they are still a single car. Grouping is by the visit id only, never by plate, date or customer name.
import { goesHomeOn } from "./car-stay.js";
import type { JobStatus, ServiceJob } from "./types/job.js";

/** The job that speaks for the car, with every service, the whole amount and all its jobs. */
export type VisitCar = ServiceJob & { parts: ServiceJob[] };

/** What the car is doing now: work beats waiting, waiting beats ready, and it has left only when everything has. */
const SPEAKS: readonly JobStatus[] = ["IN_PROGRESS", "QUALITY_CHECK", "VEHICLE_RECEIVED", "STANDBY", "PENDING_VEHICLE", "READY_FOR_DELIVERY", "DELIVERED", "CANCELLED"];
const rank = (j: ServiceJob) => { const i = SPEAKS.indexOf(j.status); return i < 0 ? SPEAKS.length : i; };

function paid(lead: ServiceJob, parts: ServiceJob[]): ServiceJob["paymentStatus"] {
  const owing = parts.filter((j) => j.totalAmount > 0);
  const first = owing[0];
  if (!first) return lead.paymentStatus;
  return owing.every((j) => j.paymentStatus === first.paymentStatus) ? first.paymentStatus : "partial";
}

export function visitCars(jobs: readonly ServiceJob[]): VisitCar[] {
  const groups = new Map<string, ServiceJob[]>();
  for (const j of jobs) {
    const key = j.visitId ? `visit:${j.visitId}` : `job:${j.id}`;
    const list = groups.get(key);
    if (list) list.push(j); else groups.set(key, [j]);
  }
  return [...groups.values()].flatMap((parts): VisitCar[] => {
    const live = parts.filter((j) => j.status !== "CANCELLED");
    const kept = live.length ? live : parts;
    const lead = [...kept].sort((a, b) => rank(a) - rank(b) || a.estimatedEndAt.localeCompare(b.estimatedEndAt) || a.id.localeCompare(b.id))[0];
    if (!lead) return [];
    if (parts.length === 1) return [{ ...lead, parts }];
    // The car stands where any unfinished service has it, even when the next service has no bay yet.
    const bayId = lead.bayId || kept.find((j) => j.bayId && j.status !== "DELIVERED")?.bayId || "";
    return [{ ...lead, bayId, lines: kept.flatMap((j) => j.lines ?? []), totalAmount: kept.reduce((n, j) => n + j.totalAmount, 0), paymentStatus: paid(lead, kept), parts }];
  });
}
/** When the whole car should be ready: the latest end among the services still going ahead. */
export const visitReadyAt = (car: VisitCar): string => car.parts.filter((j) => j.status !== "CANCELLED").map((j) => j.estimatedEndAt).sort().at(-1) ?? car.estimatedEndAt;
/** The day the whole car goes home, when any of its work keeps it for days. */
export const visitHomeOn = (car: VisitCar): string | null => {
  const going = car.parts.filter((j) => j.status !== "CANCELLED");
  return going.some((j) => j.stay) ? going.map(goesHomeOn).sort().at(-1) ?? null : null;
};
