import type { AttendanceRecord } from "@autodeck/core";

const add = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Monday to Sunday of the week this day is in. */
export function weekDays(today: string): string[] {
  const monday = add(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => add(monday, i));
}

/** Minutes worked on a day; for a day still running, the time since check in. */
export function minutesOn(r: AttendanceRecord | null | undefined, now: number): number {
  if (!r?.checkInAt) return 0;
  return r.checkOutAt ? r.workedMinutes : Math.max(0, Math.round((now - Date.parse(r.checkInAt)) / 60_000));
}

const FULL_DAY = 9 * 60;
export interface WeekBar { day: string; label: string; share: number; today: boolean; spoken: string }

/** One bar for each day. Sunday shows only when someone worked it. */
export function weekBars(days: Record<string, AttendanceRecord>, todayRecord: AttendanceRecord | null, today: string, now: number): { bars: WeekBar[]; total: string } {
  const rows = weekDays(today).map((day) => ({ day, minutes: minutesOn(day === today ? todayRecord : days[day], now) }));
  const name = (day: string, weekday: "short" | "long") => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday, timeZone: "UTC" });
  const words = (m: number) => (m ? `${Math.floor(m / 60)} h ${m % 60} min` : "no hours");
  const sum = rows.reduce((n, r) => n + r.minutes, 0);
  return {
    bars: rows.filter((r, i) => i < 6 || r.minutes > 0).map((r) => ({ day: r.day, label: name(r.day, "short"), share: Math.min(1, r.minutes / FULL_DAY), today: r.day === today, spoken: `${name(r.day, "long")}, ${words(r.minutes)}` })),
    total: sum ? words(sum) : "",
  };
}
