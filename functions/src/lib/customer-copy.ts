// Customer copies (launch plan Phase 2, approved 22 Dec 2026).
//
// Customers no longer read bookings/{id} or payments/{id} directly. A Cloud Function keeps
// customerBookings/{id} and customerPayments/{id} in sync, built here from the staff record
// with every staff-only field taken out: staff notes, the recording employee, staff ids,
// provider (Razorpay) ids and the counter UPI or cash reference.
//
// These are deny lists on purpose: a field a customer screen uses keeps working, and the
// unit tests pin each private field so it cannot come back unnoticed. A new private field
// on Booking or Payment must be added here in the same pull request.

type Doc = Record<string, unknown>;

/** Booking fields a customer never sees. */
export const BOOKING_PRIVATE_FIELDS = [
  "assignedEmployeeId",
  "bayReleasedBy",
  "cancellationFeeSettledBy",
  "cancellationFeeNote",
  "idempotencyKey",
] as const;

/** Payment fields a customer never sees. */
export const PAYMENT_PRIVATE_FIELDS = [
  "razorpayPaymentLinkId",
  "razorpayPaymentId",
  "razorpayOrderId",
  "razorpayRefundId",
  "priorLinkIds",
  "priorOrderIds",
  "providerEventId",
  "linkCreateLeaseId",
  "orderAmbiguous",
  "manualReference",
  "recordedBy",
  "externalReturnRecordId",
] as const;

function omit(source: Doc, fields: readonly string[]): Doc {
  const out: Doc = { ...source };
  for (const f of fields) delete out[f];
  return out;
}

/** The customer's copy of a booking. */
export function customerBookingCopy(booking: Doc): Doc {
  const out = omit(booking, BOOKING_PRIVATE_FIELDS);
  // Office answered the quote for the customer: the customer sees how and when, not which staff member or their note.
  const answered = booking["quoteAnsweredByOffice"] as Doc | undefined;
  if (answered && typeof answered === "object") out["quoteAnsweredByOffice"] = { channel: answered["channel"] ?? null, at: answered["at"] ?? null };
  // A reschedule decision keeps the customer's own note and the outcome; the deciding staff member and their note stay private.
  const request = booking["rescheduleRequest"] as Doc | null | undefined;
  if (request && typeof request === "object") out["rescheduleRequest"] = omit(request, ["decidedBy", "decisionNote", "decisionIdempotencyKey", "idempotencyKey"]);
  // A referral free wash: the customer sees that it applied, never the other customer's id.
  const referral = booking["referral"] as Doc | undefined;
  if (referral && typeof referral === "object") out["referral"] = { redemptionId: referral["redemptionId"] ?? null };
  return out;
}

/** The customer's copy of a payment. */
export function customerPaymentCopy(payment: Doc): Doc {
  const out = omit(payment, PAYMENT_PRIVATE_FIELDS);
  // Extra captures stay visible as amounts and times only, without provider payment ids.
  const over = payment["overpayments"];
  if (Array.isArray(over)) out["overpayments"] = over.map((o: Doc) => ({ amount: o["amount"] ?? null, currency: o["currency"] ?? null, at: o["at"] ?? null }));
  return out;
}
