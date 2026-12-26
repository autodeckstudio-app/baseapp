// When a customer is likely to want the next visit. Used for the one reminder and for the day "Book your next visit" opens on.
/** One reminder once someone has been away this long. Earlier for people who come more often than that. */
export const WINBACK_DAYS = 60;
const SOONEST_DAYS = 30, GRACE_DAYS = 7, DAY = 86_400_000;

/** How often this person comes: the middle of the gaps between visits. Null until there are three visits on different days. */
export function usualGapDays(visits: readonly string[]): number | null {
  const at = [...new Set(visits.map((v) => Date.parse(v)).filter((t) => !Number.isNaN(t)).map((t) => Math.floor((t + 330 * 60_000) / DAY)))].sort((a, b) => a - b);
  if (at.length < 3) return null;
  const gaps = at.slice(1).map((t, i) => t - (at[i] ?? t)).sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)] ?? null;
}

/** Days after the last visit to send the reminder: a week past their own habit, between 30 and 60. */
export const reminderAfterDays = (visits: readonly string[]): number => {
  const gap = usualGapDays(visits);
  return gap === null ? WINBACK_DAYS : Math.min(WINBACK_DAYS, Math.max(SOONEST_DAYS, gap + GRACE_DAYS));
};

/** The day to open for the next wash, counted from the last one: their own habit, two weeks for a Club member, otherwise a month. Never in the past. */
export function nextVisitDay(visits: readonly string[], member: boolean, now: number): string {
  const days = Math.min(WINBACK_DAYS, Math.max(7, usualGapDays(visits) ?? (member ? 14 : 30)));
  const last = Math.max(...visits.map((v) => Date.parse(v)).filter((t) => !Number.isNaN(t)), 0) || now;
  return new Date(Math.max(now, last + days * DAY) + 330 * 60_000).toISOString().slice(0, 10);
}

export interface WinbackInput {
  /** customerId -> ISO times of their finished visits. */
  visits: Record<string, string[]>;
  /** People we already have a reason to hear from or write to: an open booking, a running plan, a wash waiting. */
  skip: Set<string>;
  /** customerId -> ISO time of the last reminder. */
  lastNudge: Record<string, string>;
  now: number;
}

/** Who to write to now. One reminder for each time away: nothing more until they have been here again. */
export function selectWinbackTargets(i: WinbackInput): string[] {
  return Object.entries(i.visits).flatMap(([id, visits]) => {
    const last = Math.max(...visits.map((v) => Date.parse(v)).filter((t) => !Number.isNaN(t)));
    if (!Number.isFinite(last) || i.skip.has(id) || i.now - last < reminderAfterDays(visits) * DAY) return [];
    return Date.parse(i.lastNudge[id] ?? "") > last ? [] : [id];
  }).sort();
}
