// "Customer pays later" (owner, 23 Dec 2026): the car goes home, the money stays on the "To collect" list until it is paid.
// There is no day limit. Every figure is in paise and comes from the job the server priced.
import type { ServiceJob } from "./types/job.js";

type MoneyJob = Pick<ServiceJob, "status" | "paymentStatus" | "totalAmount" | "combinedSettlement" | "offlineSettlement">;
/** A free check costs nothing, so there is nothing to take and no bill. Extra work agreed during it is paid like any other. */
export const isFreeCheck = (j: { checkOf?: string | undefined; totalAmount: number }): boolean => Boolean(j.checkOf) && j.totalAmount === 0;

type GoneJob = MoneyJob & Pick<ServiceJob, "id" | "sealedAt" | "statusHistory" | "visitId">;

/** What the customer still has to pay on this job, after an advance and any money already taken at the counter. */
export function jobDuePaise(j: MoneyJob): number {
  if (j.status === "CANCELLED" || (j.paymentStatus !== "unpaid" && j.paymentStatus !== "partial")) return 0;
  const due = j.totalAmount - (j.combinedSettlement?.advanceCapturedPaise ?? 0) - (j.offlineSettlement?.appliedPaise ?? 0);
  return Number.isSafeInteger(due) && due > 0 ? due : 0;
}

/** The office said yes and there is still money to come, or it was a free check: this car may go home without a payment. */
export const mayGoHomeUnpaid = (j: MoneyJob & Pick<ServiceJob, "payLater" | "checkOf">): boolean => !!j.payLater && jobDuePaise(j) > 0 || isFreeCheck(j);

/** A free Club wash: nothing to take. Handing the car over closes it with the plan. */
export const paidByClub = (j: MoneyJob & Pick<ServiceJob, "membershipWashUsed">, booking?: { membershipWashUsed?: boolean } | null): boolean =>
  (j.membershipWashUsed === true || booking?.membershipWashUsed === true) && j.totalAmount === 0 && j.paymentStatus !== "paid" && j.status !== "CANCELLED";

/** The car has gone home and money is still to come in. */
export const isToCollect = (j: MoneyJob): boolean => j.status === "DELIVERED" && jobDuePaise(j) > 0;

/** The day the car went home, or null when it was never recorded. */
export const handedOverAt = (j: Pick<ServiceJob, "sealedAt" | "statusHistory">): string | null =>
  j.sealedAt ?? [...(j.statusHistory ?? [])].reverse().find((h) => h.status === "DELIVERED")?.changedAt ?? null;

/** One line on "To collect": one car visit, even when several services were done in it. */
export type ToCollectEntry<J> = { key: string; job: J; jobs: J[]; duePaise: number; since: string | null };

export function toCollect<J extends GoneJob>(jobs: J[]): { entries: ToCollectEntry<J>[]; count: number; totalPaise: number } {
  const byVisit = new Map<string, J[]>();
  for (const j of jobs.filter(isToCollect)) {
    const key = j.visitId ?? j.id;
    byVisit.set(key, [...(byVisit.get(key) ?? []), j]);
  }
  const entries = [...byVisit].flatMap(([key, list]) => {
    const job = list[0];
    return job ? [{ key, job, jobs: list, duePaise: list.reduce((s, j) => s + jobDuePaise(j), 0), since: handedOverAt(job) }] : [];
  // Longest waiting first: that is the one to call.
  }).sort((a, b) => (a.since ?? "").localeCompare(b.since ?? ""));
  return { entries, count: entries.length, totalPaise: entries.reduce((s, e) => s + e.duePaise, 0) };
}

/** Whole days in India between two moments, never below 0. */
export function daysSince(iso: string, nowMs: number): number {
  const day = (ms: number) => Math.floor((ms + 330 * 60_000) / 86_400_000);
  return Math.max(0, day(nowMs) - day(Date.parse(iso)));
}

/** A staff request to let the customer pay later: a normal job request whose text starts with this. */
export const PAY_LATER_PREFIX = "Pay later: ";
export const isPayLaterRequest = (r: { targetType: string; reason: string }): boolean => r.targetType === "job" && r.reason.startsWith(PAY_LATER_PREFIX);
