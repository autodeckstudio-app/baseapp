// The office reads one customer's alerts on that customer's Admin page (launch plan Phase 2).
// Notifications are otherwise readable only by the person they are addressed to.
// Admin and owner only, own tenant only, the latest 50, customer-facing fields only.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { getCustomerNotificationsSchema, getCustomerNotificationsResponseSchema, type GetCustomerNotificationsResponse } from "../../schemas/notification.js";

const LIMIT = 50;

export const getCustomerNotifications = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<GetCustomerNotificationsResponse> => {
  const user = extractUser(request);
  assertRole(user, "admin", "superadmin");
  const { customerId } = validate(getCustomerNotificationsSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "read.customerNotifications");
  const db = getFirestore();
  const customer = (await db.collection(COLLECTIONS.customers()).doc(customerId).get()).data();
  if (!customer || (user.claims.role !== "superadmin" && customer["tenantId"] !== user.claims.tenantId)) throw new HttpsError("not-found", "Customer not found.");
  const tenantId = String(customer["tenantId"]);
  // Newer alerts address the customer record id; older ones may address the sign-in id.
  const recipients = [...new Set([customerId, customer["authUid"]].filter((v): v is string => typeof v === "string" && v.length > 0))];
  const snap = await db.collection(COLLECTIONS.notifications())
    .where("tenantId", "==", tenantId).where("userId", "in", recipients)
    .orderBy("createdAt", "desc").limit(LIMIT).get();
  const notifications = snap.docs.map((d) => {
    const n = d.data();
    return {
      id: d.id, tenantId, userId: String(n["userId"]), type: String(n["type"] ?? ""), title: String(n["title"] ?? ""), body: String(n["body"] ?? ""),
      entityType: typeof n["entityType"] === "string" ? n["entityType"] : null, entityId: typeof n["entityId"] === "string" ? n["entityId"] : null,
      createdAt: String(n["createdAt"] ?? ""), readAt: typeof n["readAt"] === "string" ? n["readAt"] : null,
    };
  });
  return getCustomerNotificationsResponseSchema.parse({ notifications });
});
