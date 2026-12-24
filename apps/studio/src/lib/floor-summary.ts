// Pure helpers for the Today dashboard and the Bays board: where every car is in the job, and how full each bay type is.
import { jobHoldsBay, type ServiceJob } from "@autodeck/core";
import { jobKind, KIND_LABEL, type JobKind } from "@autodeck/core";

/** The floor stages shown on Today, in job order. "Due" is a booked car that has not arrived yet. */
export const PIPELINE = [
  { key: "PENDING_VEHICLE", label: "Due" },
  { key: "VEHICLE_RECEIVED", label: "Arrived" },
  { key: "IN_PROGRESS", label: "Work" },
  { key: "QUALITY_CHECK", label: "QC" },
  { key: "READY_FOR_DELIVERY", label: "Ready" },
] as const;

export function stagePipeline(jobs: Pick<ServiceJob, "status">[]): { key: string; label: string; count: number }[] {
  return PIPELINE.map((p) => ({ ...p, count: jobs.filter((j) => j.status === p.key).length }));
}

type BayLike = { id: string; bayType: string; active: boolean };
export type KindLoad = { kind: JobKind; label: string; used: number; total: number };

/** Active bays per kind (wash, protection, garage) and how many of them hold a car right now. Inactive bays are left out. */
export function bayLoadByKind(bays: BayLike[], jobs: ServiceJob[], now: number): KindLoad[] {
  const held = new Set(jobs.filter((j) => jobHoldsBay(j, now)).map((j) => j.bayId));
  const order: JobKind[] = ["wash", "protection", "garage"];
  return order
    .map((kind) => {
      const list = bays.filter((b) => b.active && jobKind(b.bayType) === kind);
      return { kind, label: KIND_LABEL[kind], total: list.length, used: list.filter((b) => held.has(b.id)).length };
    })
    .filter((k) => k.total > 0);
}

/** Which free bay a walk-in should start on: the one it was opened from if still free, else the first free one. */
export function pickFreeBay(freeBayIds: string[], preferred: string | null | undefined): string | null {
  if (preferred && freeBayIds.includes(preferred)) return preferred;
  return freeBayIds[0] ?? null;
}
