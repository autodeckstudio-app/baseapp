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
