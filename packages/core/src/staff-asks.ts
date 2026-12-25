// What someone on the team asks the office for: days off, and extra time worked (owner, 25 Dec 2026).
// Extra time stands on the day it was worked; days off stand here until the office answers.
import type { StaffMonth } from "./staff-pay.js";

export interface LeaveAsk {
  id: string;
  tenantId: string;
  studioId: string;
  employeeId: string;
  employeeAuthUid: string;
  name: string;
  from: string; // YYYY-MM-DD
  to: string;
  note: string;
  status: "asked" | "paid" | "unpaid" | "declined";
  askedAt: string;
  decidedAt: string | null;
}
export const LEAVE_WORD: Record<LeaveAsk["status"], string> = { asked: "Waiting for the office", paid: "Yes, paid", unpaid: "Yes, not paid", declined: "The office said no" };
/** Longest time off asked for in one go. */
export const LEAVE_MAX_DAYS = 31;
/** Extra time can be added for today and the week before. */
export const OVERTIME_DAYS_BACK = 7;

/** One thing waiting for the office's answer. */
export type StaffAsk =
  | { kind: "overtime"; employeeId: string; name: string; date: string; minutes: number; note: string }
  | { kind: "leave"; id: string; employeeId: string; name: string; from: string; to: string; note: string };

/** What one person sees about themself. Nobody else on the team can read it. */
export interface MyMonth { month: string; today: string; mine: StaffMonth; leave: LeaveAsk[] }

const DAY = 86_400_000;
export function datesBetween(from: string, to: string): string[] {
  const n = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
  return Array.from({ length: Math.max(0, Math.min(n, LEAVE_MAX_DAYS)) + 1 }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * DAY).toISOString().slice(0, 10));
}
