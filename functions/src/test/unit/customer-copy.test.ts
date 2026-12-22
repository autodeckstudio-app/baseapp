import { describe, expect, it } from "vitest";
import { BOOKING_PRIVATE_FIELDS, PAYMENT_PRIVATE_FIELDS, customerBookingCopy, customerPaymentCopy } from "../../lib/customer-copy.js";

const booking = {
  id: "b1", tenantId: "t", studioId: "s", customerId: "c1", status: "CONFIRMED", totalAmount: 70000, notes: "Please call before",
  assignedEmployeeId: "emp-7", bayReleasedBy: "emp-2", cancellationFeeSettledBy: "emp-3", cancellationFeeNote: "waived, regular",
  idempotencyKey: "key-1",
  quoteAnsweredByOffice: { by: "emp-9", channel: "phone", note: "said yes on call", at: "2026-12-20T10:00:00Z" },
  rescheduleRequest: { requestedDate: "2026-12-24", requestedTime: "10:00", requestedAt: "x", status: "declined", note: "can we move it", decidedBy: "emp-4", decisionNote: "bay full", decisionIdempotencyKey: "k2", idempotencyKey: "k1", baseScheduledAt: "y" },
  referral: { redemptionId: "r1", referrerId: "other-customer" },
};

const payment = {
  id: "p1", tenantId: "t", customerId: "c1", amount: 70000, currency: "INR", status: "COMPLETED", method: "upi_manual", invoiceId: "i1",
  paymentUrl: "https://rzp.io/x", razorpayPaymentLinkId: "plink_1", razorpayPaymentId: "pay_1", razorpayOrderId: "order_1", razorpayRefundId: "rfnd_1",
  priorLinkIds: ["plink_0"], priorOrderIds: ["order_0"], providerEventId: "evt_1", linkCreateLeaseId: "lease", orderAmbiguous: false,
  manualReference: "UPI 4471 9921", recordedBy: "emp-5", externalReturnRecordId: "ret-1",
  overpayments: [{ providerPaymentId: "pay_2", amount: 100, currency: "INR", at: "z" }],
};

describe("customer booking copy", () => {
  const copy = customerBookingCopy(booking);
  it("drops every staff-only booking field", () => {
    for (const f of BOOKING_PRIVATE_FIELDS) expect(copy).not.toHaveProperty(f);
    expect(JSON.stringify(copy)).not.toMatch(/emp-|said yes on call|bay full|other-customer|waived, regular/);
  });
  it("keeps what the customer's screens use, including their own note", () => {
    expect(copy).toMatchObject({ id: "b1", status: "CONFIRMED", totalAmount: 70000, notes: "Please call before" });
    expect(copy["quoteAnsweredByOffice"]).toEqual({ channel: "phone", at: "2026-12-20T10:00:00Z" });
    expect(copy["rescheduleRequest"]).toMatchObject({ status: "declined", note: "can we move it", requestedDate: "2026-12-24" });
    expect(copy["referral"]).toEqual({ redemptionId: "r1" });
  });
});

describe("customer payment copy", () => {
  const copy = customerPaymentCopy(payment);
  it("drops provider ids, the counter reference and the recording staff member", () => {
    for (const f of PAYMENT_PRIVATE_FIELDS) expect(copy).not.toHaveProperty(f);
    expect(JSON.stringify(copy)).not.toMatch(/plink_|pay_|order_|rfnd_|evt_|UPI 4471|emp-5/);
  });
  it("keeps the amount, status, invoice and the pay link the customer opens", () => {
    expect(copy).toMatchObject({ id: "p1", amount: 70000, status: "COMPLETED", invoiceId: "i1", paymentUrl: "https://rzp.io/x" });
    expect(copy["overpayments"]).toEqual([{ amount: 100, currency: "INR", at: "z" }]);
  });
});
