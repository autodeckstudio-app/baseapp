// The office has looked at a "check by hand" notice and is done with it. The notice goes; the audit log keeps what it said.
// Nothing about money or bookings changes here.
import { onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { clearStaffAlertSchema } from "../../schemas/office.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

export const clearStaffAlert = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(clearStaffAlertSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "office.alertDone");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.staffAlerts()).doc(data.alertId);
  await db.runTransaction(async (tx) => {
    const a = (await tx.get(ref)).data();
    if (!a) return; // already gone: two taps are one
    assertTenant(user, a["tenantId"] as string);
    tx.delete(ref);
    writeAuditLog(tx, { action: "staffAlert.cleared", entityType: "StaffAlert", entityId: data.alertId, user, studioId: (a["studioId"] as string | null | undefined) ?? null, before: { kind: a["kind"] ?? null, paymentId: a["paymentId"] ?? null, createdAt: a["createdAt"] ?? null }, after: { cleared: true } });
  });
  return { ok: true };
});
