import { z } from "zod";

// Payments key off jobId — the payable operational job — not bookingId, so the
// same functions work uniformly whether the job originated from a booking or
// a walk-in. bookingId remains on the Payment/Invoice records themselves as an
// optional (nullable) cross-reference, never as the required lookup key.
export const initiatePaymentSchema = z.object({
  jobId: z.string().min(1),
  method: z.enum(["razorpay_payment_link", "cash", "upi_manual", "bank_transfer"]),
}).strict();

export const confirmPaymentMockSchema = z.object({
  paymentId: z.string().min(1),
  // 'success' simulates a successful provider webhook; 'failure' simulates a failed payment
  mockResult: z.enum(["success", "failure"]),
}).strict();

export const recordManualPaymentSchema = z.object({
  jobId: z.string().min(1),
  method: z.enum(["cash", "upi_manual", "bank_transfer"]),
  // .nullish(): the Firebase JS callable serializer delivers omitted optional
  // fields as null (see schemas/membership.ts note).
  manualReference: z.string().nullish(),
}).strict();

export const confirmManualPaymentSchema = z.object({
  paymentId: z.string().min(1),
}).strict();

/** Office clears a payment that never finished. */
export const clearPaymentSchema = z.object({
  paymentId: z.string().min(1).max(200),
}).strict();

export const initiateRefundSchema = z.object({
  paymentId: z.string().min(1),
  reason: z.string().min(1).max(500),
}).strict();

/** Rule C: the admin confirms or declines a refund above the second-approval threshold. */
export const decideRefundRequestSchema = z.object({
  requestId: z.string().min(1).max(200),
  decision: z.enum(["approve", "decline"]),
  note: z.string().trim().min(3).max(300),
}).strict();

export const processRefundOutboxSchema = z.object({
  limit: z.number().int().min(1).max(50).nullish(),
}).strict();

export const createCheckoutOrderSchema = z.object({ paymentId: z.string().min(1) }).strict();

export const verifyCheckoutPaymentSchema = z.object({
  paymentId: z.string().min(1),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
}).strict();


export const settleManualRefundSchema = z.object({
  paymentId: z.string().min(1),
  // The office's acknowledgement that the money was physically returned
  // (e.g. "handed back at the counter"). Required: settling is the moment
  // the books start saying "returned", so it needs a human note.
  note: z.string().trim().min(3).max(500),
}).strict();
