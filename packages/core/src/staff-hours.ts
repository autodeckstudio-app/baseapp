// Hours count only while the studio is open (owner, 25 Dec 2026). Coming early or staying late changes nothing by itself,
// and a day nobody closed ends at closing time. Extra time is asked for as overtime and approved by the office.
import type { AttendanceRecord } from "./types/attendance.js";

type Day = Pick<AttendanceRecord, "checkInAt" | "checkOutAt" | "breaks" | "opensAt" | "closesAt">;
const HOUR_MS = 3_600_000;
const ms = (iso: string) => Date.parse(iso);

/** When they left, or closing time once it has passed. Null while the day still runs. */
export function leftAt(d: Pick<Day, "checkInAt" | "checkOutAt" | "closesAt">, nowMs: number): string | null {
  if (!d.checkInAt) return null;
  return d.checkOutAt ?? (d.closesAt && nowMs >= ms(d.closesAt) ? d.closesAt : null);
}

/** Minutes that count: inside opening hours, less breaks. A break nobody ended counts as one hour once the day is over. */
export function countedMinutes(d: Day, nowMs: number): number {
  if (!d.checkInAt) return 0;
  const left = leftAt(d, nowMs);
  const from = Math.max(ms(d.checkInAt), d.opensAt ? ms(d.opensAt) : 0);
  const to = Math.min(left ? ms(left) : nowMs, d.closesAt ? ms(d.closesAt) : Infinity);
  const off = (d.breaks ?? []).reduce((n, b) => {
    const end = b.endedAt ? ms(b.endedAt) : left ? ms(b.startedAt) + HOUR_MS : to;
    return n + Math.max(0, Math.min(end, to) - Math.max(ms(b.startedAt), from));
  }, 0);
  return Math.max(0, Math.round((to - from - off) / 60_000));
}

/** Choices for extra time, in minutes. */
export const OVERTIME_CHOICES: readonly number[] = [30, 60, 90, 120, 180, 240];
export const OVERTIME_MAX = 8 * 60;
/** "2 h", "1 h 30 min", "45 min". */
export function timeText(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  return [h ? `${h} h` : "", m || !h ? `${m} min` : ""].filter(Boolean).join(" ");
}
