// Track A2: no-show admin review handlers (fresh, fake store + mocked middleware).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeFirestore } from "./fake-firestore.js";

const h = vi.hoisted(() => ({ db: null as any, data: null as any }));
vi.mock("../../middleware/auth.js", () => ({
  extractUser: () => ({ uid: "admin1", claims: { tenantId: "t1", role: "admin", studioId: "s1" } }),
  assertTenant: vi.fn(), assertStudio: vi.fn(), assertRole: vi.fn(),
}));
vi.mock("../../middleware/rateLimit.js", () => ({ enforceRateLimit: vi.fn(), subjectFrom: () => "admin1" }));
vi.mock("../../middleware/audit.js", () => ({ writeAuditLog: vi.fn() }));
vi.mock("firebase-admin/firestore", () => ({ getFirestore: () => h.db }));

import { BOOKING_RULES } from "@autodeck/core";
import { recordNoShowContact, previewNoShowResolution, resolveNoShow } from "../../functions/booking/noShowReview.js";

const missedBooking = {
  id: "b1", tenantId: "t1", studioId: "s1", customerId: "c1", status: "CANCELLED",
  missedAt: "2026-10-22T15:30:00.000Z", cancelledBy: "system",
  cancelCategories: ["washing"], totalAmount: 100000, scheduledAt: "2026-10-22T04:00:00.000Z",
};
const paidPayment = {
  id: "pay1", tenantId: "t1", studioId: "s1", targetType: "job", jobId: "job1", bookingId: "b1",
  customerId: "c1", amount: 100000, currency: "INR", method: "razorpay_payment_link", status: "completed",
  razorpayPaymentId: "rzp_pay_1", refundAmount: null,
};

beforeEach(() => {
  const f = fakeFirestore({
    bookings: { b1: { ...missedBooking } },
    jobs: { job1: { id: "job1", tenantId: "t1", studioId: "s1", bookingId: "b1", paymentStatus: "paid" } },
    payments: { pay1: { ...paidPayment } },
  });
  h.db = f.db; h.data = f.data;
  vi.clearAllMocks();
});

const req = (payload: unknown): any => ({ data: payload });

describe("no-show review", () => {
  it("records a contact note on the booking", async () => {
    const r: any = await recordNoShowContact.run(req({ bookingId: "b1", channel: "phone", note: "Called, customer forgot" }));
    expect(r.recorded).toBe(true);
    expect(h.data["bookings"]!["b1"]!["noShowContactLog"]).toHaveLength(1);
  });

  it("offers the cancellation charge of the work, or everything back", async () => {
    // Subtotal 1,100 = work 1,000 + pickup 50 + drop 50; 100 discount: the charge is 20% of 900, at most 100 before the new rules.
    const pb = { vehicleCategory: "suv", basePrice: 100000, scopeAdjustment: 0, addOns: [], subtotal: 110000, membershipDiscount: 10000, membershipDiscountPercent: null, pickupFee: 5000, dropFee: 5000, tax: 0, taxRatePercent: 0, total: 100000 };
    Object.assign(h.data["bookings"]!["b1"]!, { priceBreakdown: pb, cancelCategories: ["washing"], totalAmount: 100000 });
    const before: any = await previewNoShowResolution.run(req({ bookingId: "b1" }));
    expect(before).toMatchObject({ capturedPaise: 100000, mappedDefault: { key: "late_charge", chargePaise: 10000, refundPaise: 90000 } });
    h.data["bookings"]!["b1"]!["bookingRules"] = BOOKING_RULES;
    const now: any = await previewNoShowResolution.run(req({ bookingId: "b1" }));
    expect(now.candidates).toEqual([{ key: "late_charge", chargePaise: 18000, refundPaise: 82000 }, { key: "waive", chargePaise: 0, refundPaise: 100000 }]);
  });

  it("the charge never exceeds what was paid, and Office may take less but never more", async () => {
    Object.assign(h.data["bookings"]!["b1"]!, { bookingRules: BOOKING_RULES, cancelCategories: ["ppf"], totalAmount: 11500000, priceBreakdown: null });
    const r: any = await previewNoShowResolution.run(req({ bookingId: "b1" }));
    expect(r.mappedDefault).toMatchObject({ chargePaise: 100000, refundPaise: 0 });
    h.data["bookings"]!["b1"]!["totalAmount"] = 100000;
    await expect(resolveNoShow.run(req({ bookingId: "b1", resolution: "charge", chargePaise: 10001, reason: "more" }))).rejects.toMatchObject({ code: "invalid-argument" });
    expect(await resolveNoShow.run(req({ bookingId: "b1", resolution: "charge", chargePaise: 5000, reason: "less" }))).toMatchObject({ chargePaise: 5000 });
  });

  it("charge resolution reserves exactly captured-minus-charge in the outbox", async () => {
    const r: any = await resolveNoShow.run(req({ bookingId: "b1", resolution: "charge", chargePaise: 10000, reason: "policy charge" }));
    expect(r).toMatchObject({ resolved: true, chargePaise: 10000 });
    const rr = h.data["refundRequests"]![r.refundRequestId]!;
    expect(rr).toMatchObject({ amountPaise: 90000, status: "reserved", paymentId: "pay1" });
    expect(h.data["bookings"]!["b1"]).toMatchObject({ noShowResolution: "charge", cancellationFeeStatus: "withheld" });
  });

  it("waive reserves a full refund and marks the fee waived", async () => {
    const r: any = await resolveNoShow.run(req({ bookingId: "b1", resolution: "waive", reason: "regular customer" }));
    expect(h.data["refundRequests"]![r.refundRequestId]!["amountPaise"]).toBe(100000);
    expect(h.data["bookings"]!["b1"]!["cancellationFeeStatus"]).toBe("waived");
  });

  it("charge requires an explicit amount and never exceeds captured", async () => {
    await expect(resolveNoShow.run(req({ bookingId: "b1", resolution: "charge", reason: "x" }))).rejects.toMatchObject({ code: "invalid-argument" });
    await expect(resolveNoShow.run(req({ bookingId: "b1", resolution: "charge", chargePaise: 100001, reason: "x" }))).rejects.toMatchObject({ code: "invalid-argument" });
    expect(h.data["refundRequests"]).toBeUndefined();
  });

  it("a resolved no-show cannot be resolved twice", async () => {
    await resolveNoShow.run(req({ bookingId: "b1", resolution: "waive", reason: "first" }));
    await expect(resolveNoShow.run(req({ bookingId: "b1", resolution: "waive", reason: "second" }))).rejects.toMatchObject({ code: "already-exists" });
    expect(Object.keys(h.data["refundRequests"] ?? {}).filter((k) => k.startsWith("rr_"))).toHaveLength(1);
  });

  it("reopen stays held rather than bypassing capacity checks", async () => {
    await expect(resolveNoShow.run(req({ bookingId: "b1", resolution: "reopen", reason: "customer returning" }))).rejects.toMatchObject({ code: "failed-precondition" });
  });

  it("a booking that was not a no-show is rejected", async () => {
    h.data["bookings"]!["b1"]!["status"] = "CONFIRMED";
    await expect(previewNoShowResolution.run(req({ bookingId: "b1" }))).rejects.toMatchObject({ code: "failed-precondition" });
  });
});
