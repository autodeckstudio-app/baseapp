import { z } from "zod";
import { BOOKING_RULE_LIMITS } from "@autodeck/core";

const bayTypeEnum = z.enum(["wash", "protection", "general"]);

const operatingHoursSchema = z.object({
  dayOfWeek: z.union([
    z.literal(0),
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
  ]),
  open: z.string().regex(/^\d{2}:\d{2}$/, "open must be HH:mm"),
  close: z.string().regex(/^\d{2}:\d{2}$/, "close must be HH:mm"),
  closed: z.boolean(),
}).strict();

export const updateStudioSettingsSchema = z.object({
  studioId: z.string().min(1),
  invoiceIssuer: z.object({tradeName:z.string().trim().min(1).max(100),legalName:z.string().trim().min(1).max(150).optional(),address:z.string().trim().min(1).max(500),phone:z.string().trim().min(1).max(40),email:z.string().trim().email().max(150).optional(),gstRegistered:z.literal(false),gstin:z.null()}).strict().optional(),
  name: z.string().min(1).max(100).trim().optional(),
  timezone: z.string().min(1).max(64).optional(),
  operatingHours: z.array(operatingHoursSchema).length(7).optional(),
  taxRatePercent: z.number().min(0).max(100).optional(),
  taxDescription: z.string().min(1).max(100).trim().optional(),
}).strict();

const rule = (key: keyof typeof BOOKING_RULE_LIMITS) => z.number().int().min(BOOKING_RULE_LIMITS[key][0]).max(BOOKING_RULE_LIMITS[key][1]);
export const saveBookingRulesSchema = z.object({
  studioId: z.string().min(1),
  /** The version Office was looking at. A newer one means someone else saved first. */
  expectedVersion: z.number().int().min(0),
  rules: z.object({
    dailyFreeHours: rule("dailyFreeHours"), dailyLatePercent: rule("dailyLatePercent"),
    bigFreeHours: rule("bigFreeHours"), bigLatePercent: rule("bigLatePercent"), bigLateMaxPaise: rule("bigLateMaxPaise"),
    reservePercent: rule("reservePercent"), orderPercent: rule("orderPercent"), smallWorkMinutes: rule("smallWorkMinutes"),
    freeMoves: rule("freeMoves"), waitDays: rule("waitDays"), creditsForgiven: rule("creditsForgiven"),
    priceDays: rule("priceDays"), orderLateDays: rule("orderLateDays"),
    finishLateMinutes: rule("finishLateMinutes"), dailyNoticeMinutes: rule("dailyNoticeMinutes"), bigNoticeMinutes: rule("bigNoticeMinutes"),
    finishDays: rule("finishDays"),
  }).strict(),
}).strict();

export const addHolidaySchema = z.object({
  studioId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
  reason: z.string().max(200).trim().optional(),
}).strict();

export const removeHolidaySchema = z.object({
  studioId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
}).strict();

export const upsertBaySchema = z.object({
  studioId: z.string().min(1),
  bayId: z.string().min(1).optional(), // omit to create a new bay
  name: z.string().min(1).max(100).trim(),
  bayType: bayTypeEnum,
  active: z.boolean(),
}).strict();

export type UpdateStudioSettingsInput = z.infer<typeof updateStudioSettingsSchema>;
export type AddHolidayInput = z.infer<typeof addHolidaySchema>;
export type RemoveHolidayInput = z.infer<typeof removeHolidaySchema>;
export type UpsertBayInput = z.infer<typeof upsertBaySchema>;
