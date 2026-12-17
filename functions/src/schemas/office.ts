import { z } from "zod";

const monthString = z.string().regex(/^\d{4}-\d{2}$/, "Must be YYYY-MM");

export const getOfficeDashboardSchema = z.object({
  studioId: z.string().min(1),
}).strict();

export const getOfficeReportSchema = z.object({
  studioId: z.string().min(1),
  month: monthString,
}).strict();

export const getAccountantMoneySchema = z.object({
  studioId: z.string().min(1),
  month: monthString,
}).strict();

// Two-way app messages between a customer and the office.
export const sendOfficeMessageSchema = z.object({ text: z.string().trim().min(2).max(500) }).strict();
export const getMyMessagesSchema = z.object({}).strict();
export const listOfficeMessagesSchema = z.object({ customerId: z.string().min(1).max(128).optional() }).strict();
export const markOfficeMessagesReadSchema = z.object({ customerId: z.string().min(1).max(128) }).strict();

// Floor staff: the customer's message thread, opened from a car's job. The job decides which customer.
const jobRef = z.string().min(1).max(128).regex(/^[^/]+$/);
export const getFloorThreadSchema = z.object({ jobId: jobRef }).strict();
export const messageCustomerFromFloorSchema = z.object({ jobId: jobRef, text: z.string().trim().min(2).max(500) }).strict();
