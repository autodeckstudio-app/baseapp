import { z } from "zod";

// getBackendInfo: public, no input. Tells an app which contract the backend serves.
export const getBackendInfoRequestSchema = z.object({}).strict();
// features: which server-held launch switches are on, so a staff app does not call a
// feature that is switched off (each such call would fail with a 400). Optional so an
// app reading an older backend treats the answer as "unknown" and behaves as before.
export const backendFeaturesSchema = z.object({ store: z.boolean(), staffDocuments: z.boolean() }).strict();
export const getBackendInfoResponseSchema = z
  .object({
    apiVersion: z.number().int().positive(),
    minClientApiVersion: z.number().int().positive(),
    features: backendFeaturesSchema.optional(),
  })
  .strict();
export type GetBackendInfoResponse = z.infer<typeof getBackendInfoResponseSchema>;

// exportOldMessages / deleteOldMessages: superadmin only (launch plan Phase 2). The retired
// per-job chat (jobMessages) is exported to a file in Admin, then deleted page by page.
export const exportOldMessagesSchema = z.object({ startAfter: z.string().min(1).max(200).optional() }).strict();
export const oldMessageRowSchema = z
  .object({
    id: z.string(),
    createdAt: z.string(),
    studioId: z.string(),
    jobId: z.string(),
    customerId: z.string(),
    sender: z.string(),
    senderName: z.string(),
    text: z.string(),
  })
  .strict();
export const exportOldMessagesResponseSchema = z
  .object({ rows: z.array(oldMessageRowSchema), next: z.string().nullable(), total: z.number().int().nonnegative() })
  .strict();
export type ExportOldMessagesResponse = z.infer<typeof exportOldMessagesResponseSchema>;

export const DELETE_OLD_MESSAGES_CONFIRM = "DELETE OLD MESSAGES";
export const deleteOldMessagesSchema = z
  .object({ confirm: z.literal(DELETE_OLD_MESSAGES_CONFIRM), exportedCount: z.number().int().nonnegative() })
  .strict();
export const deleteOldMessagesResponseSchema = z
  .object({ deleted: z.number().int().nonnegative(), remaining: z.number().int().nonnegative() })
  .strict();
export type DeleteOldMessagesResponse = z.infer<typeof deleteOldMessagesResponseSchema>;
// backfillCustomerCopies: superadmin only. Fills customerBookings / customerPayments for
// records written before the copy trigger was deployed, one page per call.
export const backfillCustomerCopiesSchema = z
  .object({ kind: z.enum(["bookings", "payments", "approvals", "papers"]), startAfter: z.string().min(1).max(200).optional() })
  .strict();
export const backfillCustomerCopiesResponseSchema = z
  .object({ written: z.number().int().nonnegative(), next: z.string().nullable() })
  .strict();
export type BackfillCustomerCopiesResponse = z.infer<typeof backfillCustomerCopiesResponseSchema>;
