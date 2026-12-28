// Office Services, the Save button. Admin only; the change is live for customers, the Team app and the website at once.
import { onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { saveServicesNow } from "../../lib/service-save.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { saveServicesSchema } from "../../schemas/service-save.js";

export const saveServices = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(saveServicesSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "service.update");
  return saveServicesNow(getFirestore(), user, data);
});
