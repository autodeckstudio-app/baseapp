import { membershipDay, type CarStay } from "@autodeck/core";
import { dayWords } from "./home-stage";
// Garage helpers: the live job on one car and the care-plan ring. Pure, no hidden numbers.
import { jobStage } from "../ui/job-stage";

export const LIVE_PROGRESS: Record<string, number> = { PENDING_VEHICLE: 10, VEHICLE_RECEIVED: 25, IN_PROGRESS: 50, QUALITY_CHECK: 75, READY_FOR_DELIVERY: 100, DELIVERED: 100 };
export const LIVE_STEP_NAMES = ["Car is here", "Working on it", "Final check", "Ready"];
/** Progress values chosen so liveStep(LIVE_PROGRESS[status]) lands on the same step the booking screen shows (job-stage.ts is the source). */
const LIVE = ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"];

type JobLite = { id: string; status: string; vehicleId?: string; bookingId?: string | null; estimatedEndAt?: string | null; stay?: CarStay | null };

/** The job in the studio right now for this car, or null. */
export function liveJobForCar<J extends JobLite>(jobs: J[], vehicleId: string): J | null {
  return jobs.find((j) => j.vehicleId === vehicleId && LIVE.includes(j.status)) ?? null;
}

/** Which of the four steps the job is on (0-3). */
export function jobStep(status: string): number { return Math.max(0, jobStage(status)?.index ?? 0); }

/** Ready-by time only when the studio set one and it is still ahead. Never invented. */
export function readyBy(job: { estimatedEndAt?: string | null; stay?: CarStay | null }, now = Date.now()): string | null {
  if (job.stay) return job.stay.until >= membershipDay(now) ? dayWords(job.stay.until, membershipDay(now)) : null;
  if (!job.estimatedEndAt) return null;
  const t = new Date(job.estimatedEndAt).getTime();
  return Number.isFinite(t) && t > now ? new Date(t).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" }) : null;
}

/** Ring for an active plan: share of washes still left, plus its words. Null when there is no active plan with washes. */
export function careRing(m: { status: string; washesTotal: number; washesUsed: number; endDate?: string | null; tier?: string } | null | undefined, now = Date.now()): { fraction: number; left: number; total: number; line: string; sub: string } | null {
  if (!m || m.status !== "active" || m.washesTotal <= 0 || (m.endDate && m.endDate.slice(0, 10) < membershipDay(now))) return null;
  const left = Math.max(0, m.washesTotal - m.washesUsed);
  const days = m.endDate ? Math.max(0, Math.round((Date.parse(`${m.endDate.slice(0, 10)}T00:00:00Z`) - Date.parse(`${membershipDay(now)}T00:00:00Z`)) / 86_400_000)) : null;
  const tier = m.tier ? m.tier.charAt(0).toUpperCase() + m.tier.slice(1) : "Club";
  return { fraction: left / m.washesTotal, left, total: m.washesTotal, line: days === null ? `${tier} plan` : `${tier}, ${days} ${days === 1 ? "day" : "days"} left`, sub: left === 0 ? "No washes left on this plan" : `${left} of ${m.washesTotal} washes left` };
}
