// Take one service off a booking and keep the rest. The customer does it in the app, the admin in Office.
// Money that goes back is always the admin's yes: at once when the admin takes it off, otherwise in Needs you.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { AuthorizedUser } from "@autodeck/auth";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { getPaymentProvider } from "../../lib/razorpay-provider.js";
import { runRefundOutbox } from "../../lib/refund-outbox.js";
import { approveRemovalRefund, removeService } from "../../lib/remove-service.js";
import { assertRole, extractCustomerUser, extractUser } from "../../middleware/auth.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { approveServiceRefundSchema, removeBookingServiceSchema } from "../../schemas/booking.js";

const options = { region: "asia-south1", invoker: "public" as const, secrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"], enforceAppCheck: shouldEnforceAppCheck() };

/** The yes is saved first. If sending fails here, the request stays reserved and the refund list shows it. */
async function sendRefund(db: Firestore, user: AuthorizedUser, i: { bookingId: string; removalId: string }): Promise<void> {
  const { requestIds } = await approveRemovalRefund(db, user, i);
  for (const requestId of requestIds) {
    try { await runRefundOutbox(db, getPaymentProvider(), { requestId, runnerId: `service:${user.uid}` }); }
    catch (e) { await db.collection(COLLECTIONS.refundRequests()).doc(requestId).update({ lastError: `refund submission failed: ${e instanceof Error ? e.message : String(e)}`, updatedAt: new Date().toISOString() }).catch(() => undefined); }
  }
}

export const removeBookingService = onCall(options, async (request) => {
  const data = validate(removeBookingServiceSchema, request.data);
  const user = data.customerContext ? extractCustomerUser(request) : extractUser(request);
  const isCustomer = user.claims.role === "customer";
  if (!isCustomer && user.claims.role !== "admin") throw new HttpsError("permission-denied", "Unauthorized.");
  if (isCustomer && data.feeAction) throw new HttpsError("permission-denied", "Unauthorized.");
  await enforceRateLimit(subjectFrom(user), "booking.removeService");
  const db = getFirestore();
  const customerId = isCustomer ? await requireCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid) : null;
  const done = await removeService(db, user, { bookingId: data.bookingId, serviceId: data.serviceId, feeAction: data.feeAction ?? "charge", expected: data.expected, customerId }, data.preview === true);
  if (data.preview) return { preview: true, ...done };
  // The admin's own tap is the yes. If the refund cannot start now, it waits in Needs you.
  let refundWaiting = done.refundPaise > 0;
  if (!isCustomer && refundWaiting && done.removalId) {
    try { await sendRefund(db, user, { bookingId: data.bookingId, removalId: done.removalId }); refundWaiting = false; } catch (e) { if (!(e instanceof HttpsError)) throw e; }
  }
  return { success: true, refundWaiting, ...done };
});

export const approveServiceRefund = onCall(options, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(approveServiceRefundSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "payment.refund");
  await sendRefund(getFirestore(), user, data);
  return { success: true };
});
