import { hasReleasedBay } from "./constants.js";
import type { ServiceJob } from "./types/job.js";

type Slot = Pick<ServiceJob, "id" | "bayId" | "status" | "scheduledAt" | "estimatedEndAt" | "waitingSince" | "bookingId" | "bayReleasedAt" | "bayReleasedBy">;
const INSIDE: readonly string[] = ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"];

/** The next booked car of a bay, when the car inside will not be out by its time. Work past its planned end counts as still going on now. */
export function nextCarWaits<J extends Slot>(jobs: readonly J[], bayId: string, now: number): J | null {
  const inside = jobs.filter((j) => j.bayId === bayId && INSIDE.includes(j.status) && !hasReleasedBay(j));
  if (!bayId || !inside.length) return null;
  const free = Math.max(...inside.map((j) => (j.status === "READY_FOR_DELIVERY" ? now : Math.max(now, Date.parse(j.estimatedEndAt) || now))));
  const next = jobs.filter((j) => j.bayId === bayId && j.status === "PENDING_VEHICLE" && !j.waitingSince && Date.parse(j.estimatedEndAt) > now && !inside.some((i) => i.bookingId && i.bookingId === j.bookingId))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0];
  return next && Date.parse(next.scheduledAt) < free ? next : null;
}
