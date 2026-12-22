import { describe, expect, it } from "vitest";
import { APPROVAL_PRIVATE_FIELDS, BOOKING_PRIVATE_FIELDS, PAPER_PRIVATE_FIELDS, PAYMENT_PRIVATE_FIELDS, customerApprovalCopy, customerBookingCopy, customerPaperCopy, customerPaymentCopy } from "../../lib/customer-copy.js";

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

describe("customer approval copy", () => {
  const approval = { id: "a1", tenantId: "t", customerId: "c1", jobId: "j1", reason: "Brake pads worn", serviceName: "Brake pads", priceImpact: 250000, newTotal: 950000, status: "pending", requestedBy: "emp-8", respondedBy: "emp-9", idempotencyKey: "k" };
  const copy = customerApprovalCopy(approval);
  it("drops the requesting and responding staff ids", () => {
    for (const f of APPROVAL_PRIVATE_FIELDS) expect(copy).not.toHaveProperty(f);
    expect(JSON.stringify(copy)).not.toMatch(/emp-/);
  });
  it("keeps what the customer decides on", () => {
    expect(copy).toMatchObject({ id: "a1", reason: "Brake pads worn", serviceName: "Brake pads", priceImpact: 250000, newTotal: 950000, status: "pending" });
  });
});

describe("customer paper copy", () => {
  const paper = { id: "p1", tenantId: "t", customerId: "c1", vehicleId: "v1", kind: "INSURANCE", reference: "POL-1", status: "VERIFIED", verificationMode: "manual", expiresOn: "2027-03-01", evidencePath: "papers/p1.jpg", rejectionReason: null, createdAt: "x", createdBy: "emp-1", reviewedBy: "emp-2", notes: "customer argued at desk", inspectedPlate: "GJ01AB1234", originalInspected: true, extractedPlate: "GJ01AB1234", extractedExpiry: "2027-03-01", verificationReason: "plate_mismatch_review" };
  const copy = customerPaperCopy(paper);
  it("drops reviewer, creator, staff notes and staff transcriptions", () => {
    for (const f of PAPER_PRIVATE_FIELDS) expect(copy).not.toHaveProperty(f);
    expect(JSON.stringify(copy)).not.toMatch(/emp-|argued|plate_mismatch/);
  });
  it("keeps what the car page shows", () => {
    expect(copy).toMatchObject({ id: "p1", kind: "INSURANCE", reference: "POL-1", status: "VERIFIED", verificationMode: "manual", expiresOn: "2027-03-01", evidencePath: "papers/p1.jpg" });
  });
});
