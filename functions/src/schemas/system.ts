import { z } from "zod";

// getBackendInfo: public, no input. Tells an app which contract the backend serves.
export const getBackendInfoRequestSchema = z.object({}).strict();
export const getBackendInfoResponseSchema = z
  .object({ apiVersion: z.number().int().positive(), minClientApiVersion: z.number().int().positive() })
  .strict();
export type GetBackendInfoResponse = z.infer<typeof getBackendInfoResponseSchema>;
