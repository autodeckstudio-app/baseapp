// Reports: the last seven days against the seven before them.
import { shiftDay } from "../lib/format";

export type WeekCompare = { thisWeek: number; lastWeek: number; change: number | null };
/** Money taken per day in, two weeks out. No percentage when the week before took nothing. */
export function weekCompare(byDay: Record<string, number>, today: string): WeekCompare {
  const sum = (from: number) => Array.from({ length: 7 }, (_, i) => byDay[shiftDay(today, -(from + i))] ?? 0).reduce((a, b) => a + b, 0);
  const thisWeek = sum(0), lastWeek = sum(7);
  return { thisWeek, lastWeek, change: lastWeek > 0 ? Math.round(((thisWeek - lastWeek) / lastWeek) * 100) : null };
}
export function weekCompareText(c: WeekCompare): string {
  if (c.change === null) return c.thisWeek > 0 ? "Nothing taken in the week before" : "Nothing taken in the last two weeks";
  if (c.change === 0) return "Same as the week before";
  return `${Math.abs(c.change)}% ${c.change > 0 ? "more" : "less"} than the week before`;
}
