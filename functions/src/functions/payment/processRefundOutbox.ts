// Admin-only manual drain: runs the refund outbox against the payment
// provider (mock in dev/emulator, live Razorpay in production). No scheduler
// ever submits a refund; the daily job only looks up ones already sent.
// Refunds are submitted inline by the cancellation producer and
// drained/projected here and by the webhook; this callable is the explicit
// admin "run the outbox now" surface.
import { randomUUID } from "node:crypto";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { processRefundOutboxSchema } from "../../schemas/payment.js";
import { getPaymentProvider } from "../../lib/razorpay-provider.js";
import { runRefundOutbox } from "../../lib/refund-outbox.js";

export const processRefundOutbox = onCall({ region: "asia-south1", secrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"], enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  if (!["admin"].includes(user.claims.role)) {
    throw new HttpsError("permission-denied", "Admin role required to run the refund outbox.");
  }
  const data = validate(processRefundOutboxSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "payment.refund");
  // D5: scoped to the caller's tenant - an admin may never process another
  // tenant's refund requests.
  const result = await runRefundOutbox(getFirestore(), getPaymentProvider(), { limit: data.limit ?? 10, tenantId: user.claims.tenantId, runnerId: `${user.uid}:${randomUUID()}` });
  return result;
});
