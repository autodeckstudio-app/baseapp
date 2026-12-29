import { z } from "zod";

// The only role the roster grants is staff ("studio"). Admin is the owner's
// account alone (roleResolver.ownerEmail) and is never granted through the roster.
const staffRoleEnum = z.enum(["studio"]);

// Staff sign in on the studio app with their mobile number and a 4-digit PIN.
// The number is checked as an Indian mobile after removing spaces, dashes and +91.
const mobile = z.string().max(20).transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+91|0091|91(?=\d{10}$)|0(?=\d{10}$))/, "")).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number."));
const pin = z.string().regex(/^\d{4}$/, "The PIN must be 4 digits.");

// What they do on the floor. It is not a sign-in role.
const staffWork = z.enum(["washer", "detailer", "garage_manager", "garage_helper"]);

export const addStaffMemberSchema = z.object({
  name: z.string().min(2).max(100).trim(),
  // Staff sign in with this mobile number and a PIN (setStaffPin). An email is
  // optional, for older staff who still sign in with Google.
  email: z.string().email().trim().toLowerCase().optional(),
  phone: mobile,
  role: staffRoleEnum,
  studioId: z.string().min(1).nullable(),
  work: staffWork.optional(),
}).strict();

export const updateStaffRoleSchema = z.object({
  employeeId: z.string().min(1),
  role: staffRoleEnum,
  studioId: z.string().min(1).nullable(),
}).strict();

export const deactivateStaffMemberSchema = z.object({
  employeeId: z.string().min(1),
  // Delete someone who already left. This cannot be undone.
  forGood: z.literal(true).optional(),
}).strict();

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD");

// Admin only. A corrected name, what they do, or salary, day off, first paid day and overtime rate. Null means all work.
export const updateStaffDetailsSchema = z.object({
  employeeId: z.string().min(1).max(128),
  name: z.string().trim().min(2).max(100).optional(),
  pay: z.object({ monthlyPaise: z.number().int().min(0).max(100_000_000), dayOff: z.number().int().min(0).max(6).nullable(), from: dateString, overtimeTimes: z.union([z.literal(1), z.literal(1.5), z.literal(2)]).optional() }).strict().optional(),
  work: staffWork.nullable().optional(),
}).strict().refine((d) => d.name !== undefined || d.pay !== undefined || d.work !== undefined, "Nothing to change.");

export const restoreStaffMemberSchema = z.object({ employeeId: z.string().min(1).max(128) }).strict();
export const getFloorPeopleSchema = z.object({}).strict();

const monthString = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Must be YYYY-MM");
export const getStaffPaySchema = z.object({ month: monthString }).strict();
export const getMyMonthSchema = z.object({ month: monthString }).strict();
export const paySalarySchema = z.object({
  employeeId: z.string().min(1).max(128),
  month: monthString,
  extraPaise: z.number().int().min(-100_000_000).max(100_000_000),
  extraNote: z.string().trim().max(200).optional(),
  paidVia: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]),
  paidOn: dateString,
  // What the office saw. If a day changed since, the save is refused so nobody pays the wrong amount.
  duePaise: z.number().int().positive().max(200_000_000),
}).strict().refine((d) => d.extraPaise === 0 || !!d.extraNote, "Say what the extra amount is for.");
export const undoSalarySchema = z.object({ employeeId: z.string().min(1).max(128), month: monthString }).strict();

export const staffPinSignInSchema = z.object({ phone: mobile, pin }).strict();

// Admin only. Sets or resets a staff member's PIN, and their sign-in mobile number with it.
export const setStaffPinSchema = z.object({ employeeId: z.string().min(1).max(128), phone: mobile, pin }).strict();

export type StaffPinSignInInput = z.infer<typeof staffPinSignInSchema>;
export type SetStaffPinInput = z.infer<typeof setStaffPinSchema>;
export type AddStaffMemberInput = z.infer<typeof addStaffMemberSchema>;
export type UpdateStaffRoleInput = z.infer<typeof updateStaffRoleSchema>;
export type DeactivateStaffMemberInput = z.infer<typeof deactivateStaffMemberSchema>;
