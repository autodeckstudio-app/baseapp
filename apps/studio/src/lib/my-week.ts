import type { AttendanceRecord } from "@autodeck/core";

const add = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Monday to Sunday of the week this day is in. */
export function weekDays(today: string): string[] {
  const monday = add(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => add(monday, i));
}

/** Minutes worked on a day, breaks taken off; a day still running counts up to now. */
export function minutesOn(r: AttendanceRecord | null | undefined, now: number): number {
  if (!r?.checkInAt) return 0;
  if (r.checkOutAt) return r.workedMinutes;
  const breaks = (r.breaks ?? []).reduce((n, b) => n + (b.endedAt ? Date.parse(b.endedAt) : now) - Date.parse(b.startedAt), 0);
  return Math.max(0, Math.round((now - Date.parse(r.checkInAt) - breaks) / 60_000));
}

/** The latest day this week they forgot to check out, so they can tell the office the right time. */
export function closedForMe(days: Record<string, AttendanceRecord>): { day: string; at: string } | null {
  const r = Object.values(days).filter((d) => d.autoClosed && d.checkOutAt).sort((a, b) => b.date.localeCompare(a.date))[0];
  return r ? { day: new Date(`${r.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" }), at: r.checkOutAt! } : null;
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
