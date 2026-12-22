// Names of services by id, for labelling a customer's past bookings (launch plan Phase 2).
// Customers stop reading the services collection directly; retired services keep their name here.
// Returns the customer-facing name only, never price, rating, notes or status.
import { onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { customerServiceName } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { getServiceNamesSchema, getServiceNamesResponseSchema, type GetServiceNamesResponse } from "../../schemas/service.js";

export const getServiceNames = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<GetServiceNamesResponse> => {
  const user = extractUser(request);
  assertTenant(user, user.claims.tenantId);
  const { ids } = validate(getServiceNamesSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "read.catalogue");
  const db = getFirestore();
  const unique = [...new Set(ids)];
  const snaps = await db.getAll(...unique.map((id) => db.collection(COLLECTIONS.services()).doc(id)));
  const names: Record<string, string> = {};
  for (const snap of snaps) {
    const data = snap.data();
    if (!data || data["tenantId"] !== user.claims.tenantId) continue;
    const name = String(data["name"] ?? "").trim();
    if (name) names[snap.id] = customerServiceName(name);
  }
  return getServiceNamesResponseSchema.parse({ names });
});
