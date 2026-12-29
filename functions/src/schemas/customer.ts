import { MOBILE } from "@autodeck/core";
import { z } from "zod";

export const setupCustomerProfileSchema = z.object({
  name: z.string().min(2).max(100).trim().optional(),
  /** Their own mobile, asked once in the app (owner, 29 Dec 2026): without it nobody can call or WhatsApp them. */
  phone: z.string().regex(MOBILE).optional(),
  /** Only look: signs in someone we already know, and makes no new record for anyone else. */
  onlyKnown: z.boolean().optional(),
}).strict();

export const updateCustomerProfileSchema = z.object({
  name: z.string().min(2).max(100).trim().optional(),
  notificationPrefs: z
    .object({
      push: z.boolean(),
      quietMode: z.boolean(),
      // Which kinds of phone alert the customer wants (Settings). Missing means all on.
      topics: z
        .object({
          visits: z.boolean(),
          reminders: z.boolean(),
          quotes: z.boolean(),
          offers: z.boolean(),
        })
        .strict()
        .optional(),
    })
    .strict()
    .optional(),
}).strict();

export type SetupCustomerProfileInput = z.infer<typeof setupCustomerProfileSchema>;
export type UpdateCustomerProfileInput = z.infer<typeof updateCustomerProfileSchema>;

const customerId = z.string().min(1).max(128).regex(/^[^/]+$/);
/** Without `key` nothing changes: the answer says what would move. The key of that answer joins exactly that. */
export const joinCustomersSchema = z.object({ customerIds: z.tuple([customerId, customerId]), key: z.string().max(80).optional() }).strict();
const side = z.object({ id: z.string(), name: z.string() }).strict();
export const joinPlanSchema = z.object({
  /** The record that stays, and the one that goes into it. */
  keep: side, gone: side, counts: z.array(z.object({ what: z.string(), n: z.number().int() }).strict()),
  /** Reasons they cannot be joined. Empty when they can. */
  stops: z.array(z.string()), key: z.string(), joinId: z.string().nullable(),
}).strict();
export type JoinPlan = z.infer<typeof joinPlanSchema>;

/** Two people after all: either said before joining, or a join that is taken apart again. */
export const keepCustomersApartSchema = z.union([z.object({ customerIds: z.tuple([customerId, customerId]) }).strict(), z.object({ joinId: customerId }).strict()]);
