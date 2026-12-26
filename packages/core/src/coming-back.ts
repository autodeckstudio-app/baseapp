// Do people come back? Counted from finished visits, for one month of visitors. It decides whether a stamp card is worth it.
import type { ServiceJob } from "./types/job.js";
import { membershipDay } from "./membership-calendar.js";

export interface ComingBack {
  /** Different people who had a car finished this month. */
  people: number;
  /** Of them, how many came again within so many days. `open`: the days are not over yet, so the number can still grow. */
  within: { days: 30 | 60 | 90; people: number; open: boolean }[];
  clubWashes: number;
  /** Cars finished on each weekday, Sunday first. */
  weekdays: number[];
}

const DAYS = [30, 60, 90] as const, DAY = 86_400_000;
type Visit = Pick<ServiceJob, "customerId" | "status" | "sealedAt" | "createdAt" | "pastService" | "membershipWashUsed" | "clubCountedOn">;

/** `jobs`: every visit finished since the month began. Two jobs on one day are one visit. */
export function comingBack(jobs: readonly Visit[], month: string, now: Date | number): ComingBack {
  const daysOf = new Map<string, Set<string>>(), weekdays = [0, 0, 0, 0, 0, 0, 0];
  let clubWashes = 0;
  for (const j of jobs) {
    if (j.status !== "DELIVERED") continue;
    const day = j.pastService?.serviceDate ?? membershipDay(j.sealedAt ?? j.createdAt);
    if (day < `${month}-01`) continue;
    daysOf.set(j.customerId, (daysOf.get(j.customerId) ?? new Set()).add(day));
    if (!day.startsWith(month)) continue;
    const at = new Date(`${day}T00:00:00Z`).getUTCDay();
    weekdays[at] = (weekdays[at] ?? 0) + 1;
    if (j.membershipWashUsed || j.clubCountedOn) clubWashes += 1;
  }
  const today = Date.parse(membershipDay(now));
  const seen = [...daysOf.values()].flatMap((s) => { const [first, next] = [...s].sort(); return first?.startsWith(month) ? [{ first: Date.parse(first), next: next ? Date.parse(next) : null }] : []; });
  return {
    people: seen.length,
    within: DAYS.map((days) => ({ days, people: seen.filter((v) => v.next !== null && v.next - v.first <= days * DAY).length, open: seen.some((v) => v.next === null && today - v.first < days * DAY) })),
    clubWashes, weekdays,
  };
}
