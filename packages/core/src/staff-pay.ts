// Pay from attendance (owner, 25 Dec 2026). A monthly salary, paid by days: one missed working day takes off one day's
// pay, half a day takes off half, and a day worked on their day off adds one. Hours are shown but never change the pay;
// approved overtime is paid on top.
// Pure and in paise, so the server and the office always show the same amount.
import type { AttendanceRecord } from "./types/attendance.js";
import type { ExpensePaidVia } from "./types/expense.js";

/** Kept on the staff record. The office sets it; nobody else on the team can read it. */
export interface StaffPayTerms {
  monthlyPaise: number;
  /** Their day off each week, 0 is Sunday. Null when they have none. */
  dayOff: number | null;
  /** First day they are paid for, YYYY-MM-DD. */
  from: string;
  /** Overtime is paid at this many times a normal hour. 1 when not set. */
  overtimeTimes?: OvertimeTimes;
}
export type OvertimeTimes = 1 | 1.5 | 2;
export type DayToCheck = "overtime" | "no_record" | "short";
export interface StaffDay { date: string; expected: boolean; /** Paid half days: 0, 1 or 2. */ halves: number; check: DayToCheck | null; record: AttendanceRecord | null }
export interface MonthPay {
  /** Working days in the whole month. One day's pay is the salary divided by this. */
  workingDays: number;
  /** Days that count for pay so far, in halves of a day. */
  halves: number;
  earnedPaise: number;
  /** Approved overtime, paid on top. */
  overtimeMinutes: number;
  overtimePaise: number;
  days: StaffDay[];
}

const DAY = 86_400_000;
/** Less than this on a full day is shown to the office, which decides if it was half a day. */
export const SHORT_DAY_MINUTES = 4 * 60;
/** Used for a day the studio was closed, when there are no opening hours to go by. */
const NORMAL_DAY_MINUTES = 10 * 60;
export const monthDates = (month: string): string[] => {
  const first = Date.parse(`${month}-01T00:00:00Z`);
  return Array.from({ length: 31 }, (_, i) => new Date(first + i * DAY).toISOString().slice(0, 10)).filter((d) => d.startsWith(month));
};
export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

const PAID_HALVES = { PRESENT: 2, ON_LEAVE: 2, HALF_DAY: 1, ABSENT: 0 } as const;

/** One person's month, day by day, up to today (or the day they left). */
export function monthPay(i: { month: string; today: string; terms: StaffPayTerms | null; holidays: readonly string[]; records: readonly AttendanceRecord[]; leftOn: string | null }): MonthPay {
  const holidays = new Set(i.holidays);
  const byDate = new Map(i.records.map((r) => [r.date, r]));
  const works = (d: string) => weekdayOf(d) !== i.terms?.dayOff && !holidays.has(d);
  const dates = monthDates(i.month);
  const workingDays = dates.filter(works).length;
  const until = i.leftOn && i.leftOn < i.today ? i.leftOn : i.today;
  const days = dates.filter((d) => d <= until && (!i.terms || d >= i.terms.from || byDate.has(d))).map((date): StaffDay => {
    const record = byDate.get(date) ?? null, expected = works(date);
    // Leave on a day they do not work anyway is not an extra day.
    const halves = !record || (!expected && record.status === "ON_LEAVE") ? 0 : PAID_HALVES[record.status];
    const past = date < i.today;
    // Without a salary nothing hangs on a missing day, so it is not something to settle.
    const check = !record ? (i.terms && expected && past ? "no_record" : null)
      : record.overtime?.status === "asked" ? "overtime"
      : record.status === "PRESENT" && record.checkInAt && record.checkOutAt && !record.correctedAt && record.workedMinutes < SHORT_DAY_MINUTES ? "short" : null;
    return { date, expected, halves, check, record };
  });
  const halves = days.reduce((n, d) => n + d.halves, 0);
  // To the nearest rupee: nobody is paid in paise.
  const earnedPaise = i.terms && workingDays ? Math.round((i.terms.monthlyPaise * halves) / (2 * workingDays) / 100) * 100 : 0;
  const extra = days.flatMap((d) => (d.record?.overtime?.status === "approved" && d.record.checkInAt ? [{ minutes: d.record.overtime.minutes, day: openMinutes(d.record) }] : []));
  const dayPaise = i.terms && workingDays ? i.terms.monthlyPaise / workingDays : 0;
  const overtimePaise = i.terms && workingDays ? Math.round(extra.reduce((n, x) => n + dayPaise * (x.minutes / x.day), 0) * (i.terms.overtimeTimes ?? 1) / 100) * 100 : 0;
  return { workingDays, halves, earnedPaise, overtimeMinutes: extra.reduce((n, x) => n + x.minutes, 0), overtimePaise, days };
}

/** How long the studio was open that day: a normal hour is a day's pay divided by this. */
function openMinutes(r: AttendanceRecord): number {
  const m = r.opensAt && r.closesAt ? (Date.parse(r.closesAt) - Date.parse(r.opensAt)) / 60_000 : 0;
  return m > 0 ? m : NORMAL_DAY_MINUTES;
}

/** "22", "22.5". */
export const daysText = (halves: number): string => String(halves / 2);

/** What is handed over: earned and overtime, less advances, plus or less anything the office adds. Never below zero. */
export function payDue(i: { earnedPaise: number; overtimePaise: number; advancePaise: number; extraPaise: number }): { duePaise: number; overPaise: number } {
  const left = i.earnedPaise + i.overtimePaise - i.advancePaise + i.extraPaise;
  return { duePaise: Math.max(0, left), overPaise: Math.max(0, -left) };
}

/** A month's salary, once it is handed over. One per person per month. */
export interface SalaryPayment {
  id: string;
  tenantId: string;
  studioId: string;
  employeeId: string;
  employeeName: string;
  month: string;
  monthlyPaise: number;
  workingDays: number;
  halves: number;
  earnedPaise: number;
  overtimeMinutes: number;
  overtimePaise: number;
  advancePaise: number;
  extraPaise: number;
  extraNote: string | null;
  paidPaise: number;
  paidVia: ExpensePaidVia;
  paidOn: string;
  expenseId: string;
  createdBy: string;
  createdAt: string;
}

/** One line of the office's pay list. */
export interface StaffMonth {
  employeeId: string;
  name: string;
  active: boolean;
  terms: StaffPayTerms | null;
  pay: MonthPay;
  advancePaise: number;
  /** Cars they finished that month (car-lead.ts). Shown only; it never changes the pay. */
  cars: number;
  paid: SalaryPayment | null;
}
