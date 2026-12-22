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

// backfillCustomerCopies: superadmin only. Fills customerBookings / customerPayments for
// records written before the copy trigger was deployed, one page per call.
export const backfillCustomerCopiesSchema = z
  .object({ kind: z.enum(["bookings", "payments", "approvals", "papers"]), startAfter: z.string().min(1).max(200).optional() })
  .strict();
export const backfillCustomerCopiesResponseSchema = z
  .object({ written: z.number().int().nonnegative(), next: z.string().nullable() })
  .strict();
export type BackfillCustomerCopiesResponse = z.infer<typeof backfillCustomerCopiesResponseSchema>;
