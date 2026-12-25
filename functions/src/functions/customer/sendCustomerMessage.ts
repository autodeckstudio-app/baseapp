// Office sends a short app message to one customer (instead of a personal WhatsApp). The audit entry is the
// record and the only event source: onAuditLogCreated turns it into the customer's notification.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { z } from "zod";
import { onTheApp } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { addOfficeMessage } from "./office-messages.js";

const schema = z.object({ customerId: z.string().min(1).max(128), text: z.string().trim().min(2).max(500) }).strict();

export const sendCustomerMessage = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(schema, request.data);
  await enforceRateLimit(subjectFrom(user), "customer.message");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.customers()).doc(data.customerId);
  await db.runTransaction(async (tx) => {
    const c = (await tx.get(ref)).data();
    if (!c || c["deletedAt"]) throw new HttpsError("not-found", "Customer not found.");
    assertTenant(user, c["tenantId"] as string);
    if (!c["authUid"] || !onTheApp(c)) throw new HttpsError("failed-precondition", "This customer is not on the app yet. Call or WhatsApp them instead.");
    addOfficeMessage(db, tx, { tenantId: c["tenantId"] as string, customerId: data.customerId, text: data.text, byUid: user.uid });
    writeAuditLog(tx, { action: "customer.message_sent", entityType: "Customer", entityId: data.customerId, user, studioId: user.claims.studioId ?? "", after: { name: c["name"] ?? "" }, metadata: { text: data.text } });
  });
  return { sent: true };
});
