import { z } from "zod";

// The only role the roster grants is staff ("studio"). Admin is the owner's
// account alone (roleResolver.ownerEmail) and is never granted through the roster.
const staffRoleEnum = z.enum(["studio"]);

export const addStaffMemberSchema = z.object({
  name: z.string().min(2).max(100).trim(),
  // The Google account the person will sign in with. No password is ever
  // created: access comes from matching this verified email at sign-in.
  email: z.string().email().trim().toLowerCase(),
  phone: z.string().max(20).trim().optional(),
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

export type AddStaffMemberInput = z.infer<typeof addStaffMemberSchema>;
export type UpdateStaffRoleInput = z.infer<typeof updateStaffRoleSchema>;
export type DeactivateStaffMemberInput = z.infer<typeof deactivateStaffMemberSchema>;
