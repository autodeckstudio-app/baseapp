import type { JobStatus } from "./types/job.js";

/**
 * One name per job state, used by Admin, Studio and the Customer app alike
 * (owner decisions, 30 Nov and 16 Dec 2026: the five stages in docs/standards/design-rules.md). Screens may add a sentence of explanation,
 * but the state's name is always this.
 */
export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  STANDBY: "Arrived - standby",
  PENDING_VEHICLE: "Awaiting vehicle",
  VEHICLE_RECEIVED: "Car is here",
  IN_PROGRESS: "Working on it",
  QUALITY_CHECK: "Final check",
  READY_FOR_DELIVERY: "Ready",
  DELIVERED: "Handed over",
  CANCELLED: "Cancelled",
};

/** A car physically in the studio and being worked on: checked in through quality check. */
export const IN_STUDIO_STATUSES: readonly JobStatus[] = ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK"];
export const IN_STUDIO_LABEL = "In the studio";
export function isInStudio(status: string): boolean {
  return (IN_STUDIO_STATUSES as readonly string[]).includes(status);
}
export function jobStatusLabel(status: string): string | undefined {
  return (JOB_STATUS_LABEL as Record<string, string>)[status];
}
