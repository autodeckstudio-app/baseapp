// The owner changes the booking and payment rules (packages/core/src/booking-rule-set.ts). Every save is a new version.
// Bookings already made keep the version they were made under, so nothing a customer agreed to changes here.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { rulesInForce, type BookingRuleSet, type StudioConfig } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { saveBookingRulesSchema } from "../../schemas/studio.js";

export const saveBookingRules = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<{ bookingRules: BookingRuleSet }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(saveBookingRulesSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "studio.bookingRules");

  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.studioConfig()).doc(data.studioId);
  return db.runTransaction(async (tx) => {
    const config = (await tx.get(ref)).data() as StudioConfig | undefined;
    if (!config) throw new HttpsError("not-found", "Studio not found.");
    assertTenant(user, config.tenantId);
    const before = rulesInForce(config);
    // A saved record always moves forward, also when the stored one is damaged and the starting set is in use.
    const version = Math.max(before.version, Number.isSafeInteger(config.bookingRules?.version) ? config.bookingRules!.version : 0);
    if (data.expectedVersion !== before.version) throw new HttpsError("aborted", "The rules were changed on another screen. Look at them again before saving.");
    if ((Object.keys(data.rules) as (keyof typeof data.rules)[]).every((k) => data.rules[k] === before[k])) return { bookingRules: before };
    const bookingRules: BookingRuleSet = { version: version + 1, ...data.rules };
    tx.update(ref, { bookingRules, updatedAt: new Date().toISOString() });
    writeAuditLog(tx, {
      action: "studio.config_updated", entityType: "StudioConfig", entityId: data.studioId, user, studioId: data.studioId,
      before: { bookingRules: before }, after: { bookingRules }, metadata: { change: "booking_rules_saved" },
    });
    return { bookingRules };
  });
});
