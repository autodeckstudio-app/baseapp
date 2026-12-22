import { onCall } from "firebase-functions/v2/https";
import { API_VERSION, MIN_CLIENT_API_VERSION } from "@autodeck/core";
import { getBackendInfoRequestSchema, getBackendInfoResponseSchema, type GetBackendInfoResponse } from "../../schemas/system.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { storeReleaseEnabled } from "../../lib/release-gates.js";
import { staffDocumentsEnabled } from "../../lib/staff-documents-enabled.js";

/**
 * Public and read-only: returns the contract version this backend serves so
 * every app can tell its user to update when it is too old, and which
 * launch switches are on. No data, no writes, nothing about the caller.
 */
export const getBackendInfo = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<GetBackendInfoResponse> => {
  getBackendInfoRequestSchema.parse(request.data ?? {});
  return getBackendInfoResponseSchema.parse({
    apiVersion: API_VERSION,
    minClientApiVersion: MIN_CLIENT_API_VERSION,
    features: { store: storeReleaseEnabled(), staffDocuments: staffDocumentsEnabled() },
  });
});
