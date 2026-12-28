// Office Payments, one tap on a payment that never finished. Online ones are checked with Razorpay first, so money that did
// arrive is saved, never cleared. A UPI payment the owner looked for and did not find is cleared too. Admin only.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { clearPaymentSchema } from "../../schemas/payment.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { readPayment, settleUnfinished, type UnfinishedResult } from "../../lib/unfinished-payment.js";

export const clearPayment = onCall({ region: "asia-south1", invoker: "public", secrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"], enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<{ result: UnfinishedResult }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(clearPaymentSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "payment.clear");
  const db = getFirestore();
  const payment = await readPayment(db, data.paymentId, user.claims.tenantId);
  try {
    return { result: await settleUnfinished(db, payment, { user }) };
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    logger.error("clearPayment could not ask Razorpay", { paymentId: payment.id, error: e instanceof Error ? e.message : String(e) });
    throw new HttpsError("unavailable", "Razorpay did not answer. Nothing is changed. Try again in a minute.");
  }
});
