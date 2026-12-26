import { z } from "zod";
import { vehicleCategorySchema } from "./vehicle.js";

import { QUOTE_LABEL_MAX, QUOTE_LINE_LIMIT, QUOTE_LINE_MAX_PAISE } from "@autodeck/core";

// Extra work is a catalogue service, or typed parts and labour lines. `carSize` asks for the price of a car that is another size than booked.
const extraLine = z.object({ kind: z.enum(["part", "labour"]), label: z.string().trim().min(1).max(QUOTE_LABEL_MAX), amountPaise: z.number().int().min(1).max(QUOTE_LINE_MAX_PAISE) }).strict();
export const createApprovalSchema = z.object({
  jobId: z.string().min(1),
  serviceId: z.string().min(1).optional(),
  lines: z.array(extraLine).min(1).max(QUOTE_LINE_LIMIT).optional(),
  workMinutes: z.number().int().min(15).max(7 * 24 * 60).optional(),
  carSize: vehicleCategorySchema.optional(),
  /** The admin gives a lower price. Nobody has to say yes to it. */
  lessPaise: z.number().int().min(1).max(QUOTE_LINE_MAX_PAISE).optional(),
  quantity: z.number().int().min(1).max(20).optional(),
  reason: z.string().trim().min(1).max(1000).optional(),
  photos: z.array(z.string().min(1).max(300)).max(2).optional(),
}).strict().refine((d) => [d.serviceId, d.lines, d.carSize, d.lessPaise].filter(Boolean).length === 1, "Choose a service, type the extra work, or correct the size.")
  .refine((d) => d.carSize || d.lessPaise || d.reason, "Say what you found. The customer reads it.");

export const respondToApprovalSchema = z.object({
  approvalId: z.string().min(1),
  decision: z.enum(["approved", "rejected"]),
  /** Staff record what a customer without the app said at the studio or on the phone. Office can do it for anyone. */
  forCustomer: z.literal(true).optional(),
}).strict();

export const cancelApprovalSchema = z.object({
  approvalId: z.string().min(1),
}).strict();

// Staff-to-admin approval requests (see packages/core types/admin-approval.ts).
// Separate from the customer additional-work approval above, which is preserved unchanged.
export const requestAdminApprovalSchema = z.object({
  targetType: z.enum(["job", "booking", "pickup_request", "none"]),
  // Required unless targetType is "none"; must be null when it is "none".
  targetId: z.string().min(1).nullish(),
  reason: z.string().trim().min(3).max(1000),
  // Context only - never applied to any job, invoice or payment.
  amountPaise: z.number().int().min(0).max(10000000).nullish(),
}).strict();

export const respondToAdminApprovalSchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(1000).nullish(),
}).strict();
