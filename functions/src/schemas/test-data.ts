import { z } from "zod";

const id = z.string().min(1).max(128).regex(/^[^/]+$/);
const paise = z.number().int().nonnegative();

/** Office, Customers, Records: every customer with what is stored about them. Admin only. */
export const getCustomerRecordsSchema = z.object({}).strict();
const visitRecordSchema = z.object({
  /** A booking with its job, or a car the team checked in without a booking. */
  id: z.string(), kind: z.enum(["booking", "walkin"]), what: z.string(), car: z.string(), date: z.string(), status: z.string(),
  paidPaise: paise, onlinePaise: paise, bills: z.number().int().nonnegative(),
}).strict();
export const customerRecordSchema = z.object({
  id: z.string(), name: z.string(), phone: z.string(), email: z.string(), onApp: z.boolean(), appSince: z.string().nullable(), addedAt: z.string(),
  /** A team or office login: their own bookings can go, the person cannot. */
  team: z.boolean(),
  /** They left. Only shown while a visit or a payment of theirs is still here. */
  deleted: z.boolean(), cars: z.array(z.string()), visits: z.array(visitRecordSchema), paidPaise: paise, onlinePaise: paise, bills: z.number().int().nonnegative(),
}).strict();
export const removalSchema = z.object({ id: z.string(), at: z.string(), names: z.array(z.string()), records: z.number().int(), state: z.enum(["removing", "removed", "restored"]) }).strict();
/** Two records of one person that became one. It can be taken apart again. */
export const joinedRecordSchema = z.object({ id: z.string(), at: z.string(), names: z.array(z.string()) }).strict();
export type JoinedRecord = z.infer<typeof joinedRecordSchema>;
export type CustomerRecord = z.infer<typeof customerRecordSchema>;
export type VisitRecord = z.infer<typeof visitRecordSchema>;
export type Removal = z.infer<typeof removalSchema>;

/** Without `key` nothing changes: the answer says what would go. The key of that answer removes exactly that. */
export const removeTestRecordsSchema = z.object({
  customerIds: z.array(id).max(50), bookingIds: z.array(id).max(100), walkinIds: z.array(id).max(100),
  /** Cars for sale. */
  listingIds: z.array(id).max(50).optional(), key: z.string().max(80).optional(),
}).strict().refine((d) => d.customerIds.length + d.bookingIds.length + d.walkinIds.length + (d.listingIds?.length ?? 0) > 0, "Choose at least one.");
export const removalPlanSchema = z.object({
  key: z.string(), records: z.number().int(), counts: z.array(z.object({ what: z.string(), n: z.number().int() }).strict()),
  onlinePaise: paise, counterPaise: paise, returnedPaise: paise,
  /** Reasons this cannot go ahead. Empty when it can. */
  stops: z.array(z.string()), removalId: z.string().nullable(),
}).strict();
export type RemovalPlan = z.infer<typeof removalPlanSchema>;
export const restoreTestRecordsSchema = z.object({ removalId: id }).strict();
