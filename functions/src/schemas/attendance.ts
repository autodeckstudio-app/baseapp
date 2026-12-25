import { z } from "zod";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD");
const monthString = z.string().regex(/^\d{4}-\d{2}$/, "Must be YYYY-MM");

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Must be HH:MM");

export const attendanceCheckSchema = z.object({
  notes: z.string().max(300).optional(),
}).strict();

export const getStudioAttendanceSchema = z.object({
  studioId: z.string().min(1),
  date: dateString.optional(),
}).strict();

export const getEmployeeAttendanceSchema = z.object({
  employeeId: z.string().min(1),
  month: monthString,
}).strict();

export const markAttendanceSchema = z.object({
  employeeId: z.string().min(1),
  date: dateString,
  status: z.enum(["PRESENT", "HALF_DAY", "ABSENT", "ON_LEAVE"]),
  notes: z.string().max(300).optional(),
  // The office puts the times right: studio clock, 24 hours. `out` is empty only for a day still running.
  times: z.object({ in: clock, out: clock.nullable() }).strict().optional(),
}).strict();

// Extra time outside opening hours. The person asks for their own day; the office answers, or adds it for them.
const overtimeMinutes = z.number().int().min(15).max(480);
export const askOvertimeSchema = z.object({ date: dateString, minutes: overtimeMinutes, note: z.string().trim().min(3, "Say what the extra time was for.").max(200) }).strict();
export const decideOvertimeSchema = z.object({
  employeeId: z.string().min(1).max(128),
  date: dateString,
  yes: z.boolean(),
  // Left out: the time they asked for.
  minutes: overtimeMinutes.optional(),
  note: z.string().trim().max(200).optional(),
}).strict();

// Days off, asked before they start.
export const askLeaveSchema = z.object({ from: dateString, to: dateString, note: z.string().trim().max(200).optional() }).strict().refine((d) => d.from <= d.to, "The last day is before the first.");
export const decideLeaveSchema = z.object({ id: z.string().min(1).max(128), answer: z.enum(["paid", "unpaid", "declined"]) }).strict();

export type AttendanceCheckInput = z.infer<typeof attendanceCheckSchema>;
export type GetStudioAttendanceInput = z.infer<typeof getStudioAttendanceSchema>;
export type GetEmployeeAttendanceInput = z.infer<typeof getEmployeeAttendanceSchema>;
export type MarkAttendanceInput = z.infer<typeof markAttendanceSchema>;
