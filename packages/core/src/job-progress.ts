// How far along a job is: its stage and the time used against the estimate.
import type { ServiceJob } from "./types/job.js";

export const JOB_STAGES = ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED"] as const;
export const STAGE_SHORT: Record<(typeof JOB_STAGES)[number], string> = { VEHICLE_RECEIVED: "Arrived", IN_PROGRESS: "Work", QUALITY_CHECK: "QC", READY_FOR_DELIVERY: "Ready", DELIVERED: "Done" };

export type JobKind = "wash" | "protection" | "garage";
export function jobKind(bayType: string | null | undefined): JobKind | null {
  return bayType === "wash" ? "wash" : bayType === "protection" ? "protection" : bayType === "general" ? "garage" : null;
}
export const KIND_LABEL: Record<JobKind, string> = { wash: "Wash", protection: "Protection", garage: "Garage" };

/** Index of the current stage in the five-step bar; -1 before check-in (awaiting, standby) or when cancelled. */
export function jobStageIndex(status: string): number {
  return (JOB_STAGES as readonly string[]).indexOf(status);
}

/** Time used against the estimate, from the moment work started (or check-in) to the estimated end. */
export function jobTimeProgress(job: Pick<ServiceJob, "status" | "scheduledAt" | "estimatedEndAt" | "statusHistory">, now: number): { fraction: number; overdue: boolean; label: string } | null {
  // Work is finished once the car is ready: no clock against the estimate after that.
  if (jobStageIndex(job.status) < 0 || job.status === "DELIVERED" || job.status === "READY_FOR_DELIVERY") return null;
  const started = job.statusHistory.find((h) => h.status === "IN_PROGRESS")?.changedAt ?? job.statusHistory.find((h) => h.status === "VEHICLE_RECEIVED")?.changedAt ?? job.scheduledAt;
  const start = Date.parse(started);
  const end = Date.parse(job.estimatedEndAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const fraction = Math.min(1, Math.max(0, (now - start) / (end - start)));
  const left = Math.round((end - now) / 60000);
  const span = (m: number) => (m >= 1440 ? `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h` : m >= 120 ? `${Math.round(m / 60)} h` : m >= 60 ? (m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`) : `${m} min`);
  return { fraction, overdue: now > end, label: now > end ? `${span(-left)} over estimate` : `${span(left)} left` };
}
