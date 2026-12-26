import { z } from "zod";
import { REFERRAL_CODE_RE } from "@autodeck/core";

const tierEnum = z.enum(["starter", "silver", "gold", "platinum"]);

export const createMembershipPlanSchema = z.object({
  tier: tierEnum,
  name: z.string().min(1).max(100).trim(),
  priceInPaise: z.number().int().min(0),
  includedWashes: z.number().int().min(0),
  discountPercent: z.number().int().min(0).max(100),
  freePickups: z.number().int().min(0).max(31).nullish(),
  prioritySlot: z.boolean().nullish(),
  includedInteriorRefreshes: z.number().int().min(0).max(31).nullish(),
  // Optional plan-level wash binding: only these services consume a wash for
  // purchases under this plan. Absent/null = legacy global-flag behavior.
  washServiceIds: z.array(z.string().min(1).max(128)).min(1).max(50).nullish(),
}).strict();

// Optional fields are .nullish() not .optional(): the Firebase JS callable
// serializer encodes omitted/undefined object keys as null on the wire, so a
// client that "leaves a field out" can deliver null here (production incident
// 10 Oct 2026 - confirmMembershipPayment rejected every admin approval with
// INVALID_ARGUMENT because manualReference arrived as null).
export const updateMembershipPlanSchema = z.object({
  planId: z.string().min(1),
  name: z.string().min(1).max(100).trim().nullish(),
  priceInPaise: z.number().int().min(0).nullish(),
  includedWashes: z.number().int().min(0).nullish(),
  discountPercent: z.number().int().min(0).max(100).nullish(),
  freePickups: z.number().int().min(0).max(31).nullish(),
  prioritySlot: z.boolean().nullish(),
  includedInteriorRefreshes: z.number().int().min(0).max(31).nullish(),
  washServiceIds: z.array(z.string().min(1).max(128)).min(1).max(50).nullish(),
}).strict();

export const setMembershipPlanActiveSchema = z.object({
  planId: z.string().min(1),
  active: z.boolean(),
}).strict();

/** Today's paid wash counts as the first wash of the plan (club-wash-today.ts). The app sends what it showed to pay. */
const countedWashSchema = z.object({ jobId: z.string().min(1).max(128), toPayPaise: z.number().int().positive() }).strict();

export const purchaseMembershipSchema = z.object({
  planId: z.string().min(1),
  method: z.enum(["razorpay_payment_link", "cash", "upi_manual", "bank_transfer"]),
  idempotencyKey: z.string().min(1).max(128),
  /** The Club terms the customer was shown (booking rules version). Older apps leave it out and keep the earlier promise. */
  rulesVersion: z.number().int().min(0).nullish(),
  countWash: countedWashSchema.nullish(),
  /** The code of the friend who sent them (referral.ts). */
  friendCode: z.string().regex(REFERRAL_CODE_RE).nullish(),
}).strict();

export const upgradeMembershipSchema = z.object({
  planId: z.string().min(1),
  method: z.enum(["razorpay_payment_link", "cash", "upi_manual", "bank_transfer"]),
  idempotencyKey: z.string().min(1).max(128),
  /** The Club terms the customer was shown (booking rules version). Older apps leave it out and keep the earlier promise. */
  rulesVersion: z.number().int().min(0).nullish(),
}).strict();

export const activateMembershipSchema = z.object({
  membershipId: z.string().min(1),
}).strict();

export const cancelMembershipSchema = z.object({
  membershipId: z.string().min(1),
  reason: z.string().min(1).max(500),
}).strict();

// customerId is honored only for studio/admin callers â a customer caller's
// own uid is always used regardless of what is passed (see getMyMemberships.ts).
export const getMyMembershipsSchema = z.object({
  customerId: z.string().min(1).nullish(),
}).strict();

export const getMembershipUsageSchema = z.object({
  membershipId: z.string().min(1),
}).strict();

// One interior refresh per visit job: the (membershipId, jobId) pair is the
// idempotency key, so no separate key is needed.
export const recordMembershipRefreshSchema = z.object({
  membershipId: z.string().min(1),
  jobId: z.string().min(1),
}).strict();

export const restoreMembershipRefreshSchema = z.object({
  membershipId: z.string().min(1),
  refreshUsageId: z.string().min(1),
  reason: z.string().max(500).optional(),
}).strict();

/** The Office gives something back: one Club wash, or 30 more days on a gift. What the Office saw goes with it, so a second tap changes nothing. */
export const giveBackSchema = z.discriminatedUnion("what", [
  z.object({ what: z.literal("wash"), membershipId: z.string().min(1).max(128), washesUsed: z.number().int().min(1) }).strict(),
  z.object({ what: z.literal("gift"), code: z.string().min(1).max(40) }).strict(),
]);

export const confirmMembershipPaymentSchema = z.object({
  membershipId: z.string().min(1),
  method: z.enum(["cash", "upi_manual", "bank_transfer"]),
  manualReference: z.string().trim().max(100).nullish(),
}).strict();

export const createWalkinMembershipSchema = z.object({
  customerId: z.string().min(1),
  planId: z.string().min(1),
  method: z.enum(["cash", "upi_manual", "bank_transfer"]),
  manualReference: z.string().trim().max(100).nullish(),
  countWash: countedWashSchema.nullish(),
  /** The code of the friend who sent them (referral.ts). */
  friendCode: z.string().regex(REFERRAL_CODE_RE).nullish(),
}).strict();

export type CreateMembershipPlanInput = z.infer<typeof createMembershipPlanSchema>;
export type UpdateMembershipPlanInput = z.infer<typeof updateMembershipPlanSchema>;
export type SetMembershipPlanActiveInput = z.infer<typeof setMembershipPlanActiveSchema>;
export type PurchaseMembershipInput = z.infer<typeof purchaseMembershipSchema>;
export type ActivateMembershipInput = z.infer<typeof activateMembershipSchema>;
export type CancelMembershipInput = z.infer<typeof cancelMembershipSchema>;
export type GetMyMembershipsInput = z.infer<typeof getMyMembershipsSchema>;
export type GetMembershipUsageInput = z.infer<typeof getMembershipUsageSchema>;
export type ConfirmMembershipPaymentInput = z.infer<typeof confirmMembershipPaymentSchema>;
export type CreateWalkinMembershipInput = z.infer<typeof createWalkinMembershipSchema>;
export type RecordMembershipRefreshInput = z.infer<typeof recordMembershipRefreshSchema>;
export type RestoreMembershipRefreshInput = z.infer<typeof restoreMembershipRefreshSchema>;

// Admin upgrades a customer's active plan at the studio. Payment is studio-side only: no online link is ever started.
export const adminUpgradeMembershipSchema = z.object({
  customerId: z.string().min(1),
  planId: z.string().min(1),
  method: z.enum(["cash", "upi_manual", "bank_transfer"]),
  manualReference: z.string().trim().max(100).nullish(),
}).strict();
