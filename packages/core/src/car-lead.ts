// Who has a car, and who did the work on it (owner, 25 Dec 2026). One person has a car at a time: whoever starts the
// work gets it, and they can hand it on. Who did what comes from the ticks on the job card, which keep a name and a time.
import type { ServiceJob } from "./types/job.js";

type LeadJob = Pick<ServiceJob, "assignedEmployeeId"> & Partial<Pick<ServiceJob, "leadName">>;
/** The person who has this car now. Older jobs saved a sign-in id without a name; those count as nobody. */
export function carLead(job: LeadJob): { id: string; name: string } | null {
  return job.assignedEmployeeId && job.leadName ? { id: job.assignedEmployeeId, name: job.leadName } : null;
}

export interface CarWorker { uid: string; name: string; steps: number; lastAt: string }
type WorkedJob = Partial<Pick<ServiceJob, "workSteps" | "fitted">>;
/** Everyone who ticked work on this car, most work first. A part still on its way is not work done. */
export function carWorkers(job: WorkedJob): CarWorker[] {
  const by = new Map<string, CarWorker>();
  for (const t of [...Object.values(job.workSteps ?? {}).filter((x) => x.waiting === undefined), ...Object.values(job.fitted ?? {})]) {
    const w = by.get(t.by) ?? { uid: t.by, name: t.byName, steps: 0, lastAt: t.at };
    by.set(t.by, { ...w, name: t.at >= w.lastAt ? t.byName : w.name, steps: w.steps + 1, lastAt: t.at > w.lastAt ? t.at : w.lastAt });
  }
  return [...by.values()].sort((a, b) => b.steps - a.steps || a.name.localeCompare(b.name));
}

/** Whether this person worked on the car: they have it, or they ticked something on it. */
export function workedOn(job: LeadJob & WorkedJob, person: { id: string; authUid: string }): boolean {
  return carLead(job)?.id === person.id || (person.authUid !== "" && carWorkers(job).some((w) => w.uid === person.authUid));
}

/** Cars each person finished in a month, by staff record. A car counts once, on the day the work was done, for whoever had it then. */
export function carsFinished(jobs: readonly (LeadJob & Pick<ServiceJob, "status" | "statusHistory">)[], month: string): Map<string, number> {
  const count = new Map<string, number>();
  for (const j of jobs) {
    const lead = carLead(j);
    if (!lead || (j.status !== "READY_FOR_DELIVERY" && j.status !== "DELIVERED")) continue;
    const done = [...j.statusHistory].reverse().find((h) => h.status === "READY_FOR_DELIVERY") ?? j.statusHistory.find((h) => h.status === "DELIVERED");
    if (!done || new Date(Date.parse(done.changedAt) + 330 * 60_000).toISOString().slice(0, 7) !== month) continue;
    count.set(lead.id, (count.get(lead.id) ?? 0) + 1);
  }
  return count;
}
