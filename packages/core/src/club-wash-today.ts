// "Today's wash counts" (owner, 26 Dec 2026): a Regular Wash paid today can be the first wash of a Club plan bought the
// same day. The customer pays the rest of the plan price, so wash plus plan is always the plan price, never less.
// One place, used by the server (which decides) and the three apps (which show it).
import type { MembershipPlan } from "./types/membership.js";
import type { ServiceJob } from "./types/job.js";
import { membershipDay } from "./membership-calendar.js";
import { linePaidPaise } from "./remove-service.js";

/** The wash every plan covers when an older plan does not name its own. */
const REGULAR_WASH = ["svc-wash-regular"];
/** The smallest amount that can still be taken online. */
const MIN_LEFT_PAISE = 100;

/** Kept on the plan: the wash that became its first one. */
export interface CountedWash {
  jobId: string;
  /** What was really paid for that wash, taken off the plan price. */
  paise: number;
  /** The studio day it belongs to. */
  day: string;
  /** Bought by the customer in the app: the request ends with the day if it is not paid. */
  endsWithDay: boolean;
}

type WashJob = Pick<ServiceJob, "id" | "status" | "paymentStatus" | "sealedAt" | "statusHistory" | "serviceId" | "lines" | "priceBreakdown" | "totalAmount"> &
  Partial<Pick<ServiceJob, "membershipWashUsed" | "settlementKind" | "visitId" | "pastService" | "clubCountedOn">>;
type Plan = Pick<MembershipPlan, "priceInPaise" | "includedWashes" | "washServiceIds">;

/** The moment the work was finished: handed over, or ready and waiting for the owner of the car. */
function doneAt(job: WashJob): string | null {
  if (job.status === "DELIVERED" && job.sealedAt) return job.sealedAt;
  if (job.status !== "DELIVERED" && job.status !== "READY_FOR_DELIVERY") return null;
  return [...(job.statusHistory ?? [])].reverse().find((h) => h.status === job.status)?.changedAt ?? null;
}

/**
 * What counts towards the plan, or null. Finished today and paid in full with real money. A Club, gift, free or shared-visit
 * wash never counts, only the wash itself counts (not the other services of the visit), and one wash counts once.
 */
export function washThatCounts(job: WashJob, plan: Plan, now: Date | number | string = new Date()): { paise: number; toPayPaise: number; day: string } | null {
  const at = doneAt(job), day = membershipDay(now);
  if (!at || membershipDay(at) !== day) return null;
  if (job.paymentStatus !== "paid" || job.totalAmount <= 0) return null;
  if (job.membershipWashUsed || job.settlementKind || job.visitId || job.pastService || job.clubCountedOn) return null;
  if (plan.includedWashes < 2) return null;
  const ids = plan.washServiceIds ?? REGULAR_WASH;
  const wash = job.lines?.length ? job.lines.find((l) => ids.includes(l.serviceId))?.serviceId : ids.includes(job.serviceId) ? job.serviceId : undefined;
  if (!wash) return null;
  const paise = Math.min(linePaidPaise(job.priceBreakdown, job.serviceId, wash), job.totalAmount);
  const toPayPaise = plan.priceInPaise - paise;
  return Number.isSafeInteger(paise) && paise > 0 && toPayPaise >= MIN_LEFT_PAISE ? { paise, toPayPaise, day } : null;
}

/** The plan to show next to a finished wash: the cheapest one it counts towards. */
export function clubOfferFor<P extends Plan & Pick<MembershipPlan, "active">>(job: WashJob, plans: readonly P[], now?: Date | number | string): { plan: P; toPayPaise: number; washesLeft: number } | null {
  for (const plan of plans.filter((p) => p.active).sort((a, b) => a.priceInPaise - b.priceInPaise)) {
    const w = washThatCounts(job, plan, now);
    if (w) return { plan, toPayPaise: w.toPayPaise, washesLeft: plan.includedWashes - 1 };
  }
  return null;
}

/** A request made in the app that was not paid on the day the wash was done. */
export const countedWashOver = (m: { countedWash?: CountedWash | null }, now: Date | number | string = new Date()): boolean =>
  !!m.countedWash?.endsWithDay && m.countedWash.day < membershipDay(now);

/** At the counter: what this customer pays for this plan now, and the wash to count when one was paid today. */
export function planPriceToday(jobs: readonly WashJob[], plan: Plan, now?: Date | number | string): { payPaise: number; countWash: { jobId: string; toPayPaise: number } | null } {
  for (const job of jobs) {
    const w = washThatCounts(job, plan, now);
    if (w) return { payPaise: w.toPayPaise, countWash: { jobId: job.id, toPayPaise: w.toPayPaise } };
  }
  return { payPaise: plan.priceInPaise, countWash: null };
}
