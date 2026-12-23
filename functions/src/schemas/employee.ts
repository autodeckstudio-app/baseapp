import { z } from "zod";

// The only role the roster grants is staff ("studio"). Admin is the owner's
// account alone (roleResolver.ownerEmail) and is never granted through the roster.
const staffRoleEnum = z.enum(["studio"]);

// Staff sign in on the studio app with their mobile number and a 4-digit PIN.
// The number is checked as an Indian mobile after removing spaces, dashes and +91.
const mobile = z.string().max(20).transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+91|0091|91(?=\d{10}$)|0(?=\d{10}$))/, "")).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number."));
const pin = z.string().regex(/^\d{4}$/, "The PIN must be 4 digits.");

export const addStaffMemberSchema = z.object({
  name: z.string().min(2).max(100).trim(),
  // Staff sign in with this mobile number and a PIN (setStaffPin). An email is
  // optional, for older staff who still sign in with Google.
  email: z.string().email().trim().toLowerCase().optional(),
  phone: mobile,
  role: staffRoleEnum,
  studioId: z.string().min(1).nullable(),
}).strict();

export const updateStaffRoleSchema = z.object({
  employeeId: z.string().min(1),
  role: staffRoleEnum,
  studioId: z.string().min(1).nullable(),
}).strict();

export const deactivateStaffMemberSchema = z.object({
  employeeId: z.string().min(1),
}).strict();

export const staffPinSignInSchema = z.object({ phone: mobile, pin }).strict();

// Admin only. Sets or resets a staff member's PIN, and their sign-in mobile number with it.
export const setStaffPinSchema = z.object({ employeeId: z.string().min(1).max(128), phone: mobile, pin }).strict();

export type StaffPinSignInInput = z.infer<typeof staffPinSignInSchema>;
export type SetStaffPinInput = z.infer<typeof setStaffPinSchema>;
export type AddStaffMemberInput = z.infer<typeof addStaffMemberSchema>;
export type UpdateStaffRoleInput = z.infer<typeof updateStaffRoleSchema>;
export type DeactivateStaffMemberInput = z.infer<typeof deactivateStaffMemberSchema>;
