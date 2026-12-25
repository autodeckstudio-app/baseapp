import { describe, expect, it } from "vitest";
import { buildNotification } from "../../lib/notification-events.js";
import { cancelMoneyText } from "../../lib/money-back-notification.js";
import { fakeFirestore } from "./fake-firestore.js";

const seed = {
  bookings: { b1: { id: "b1", tenantId: "t", customerId: "c", vehicleId: "v", serviceId: "s1" }, b2: { id: "b2", tenantId: "t", customerId: "c", vehicleId: "v", serviceId: "s2" } },
  vehicles: { v: { model: "Creta" } },
  services: { s1: { name: "Wash & Wax" }, s2: { name: "Brake pads" } },
  jobs: { j1: { id: "j1", tenantId: "t", customerId: "c", bookingId: "b1", serviceId: "s1", status: "CANCELLED" }, j2: { id: "j2", tenantId: "t", customerId: "c", bookingId: "b2", serviceId: "s2", status: "PENDING_VEHICLE" } },
  carVisits: { z: { id: "z", tenantId: "t", customerId: "c", vehicleId: "v", jobIds: ["j1", "j2"] } },
  payments: { p: { id: "p", tenantId: "t", customerId: "c", bookingId: "b1" } },
};
const send = (log: Record<string, unknown>, data = seed) => buildNotification(fakeFirestore(data).db, { id: "l", tenantId: "t", metadata: {}, ...log } as never);

describe("money back messages", () => {
  it("a paid booking that is cancelled says how much comes back, and what the fee was", async () => {
    expect(await send({ action: "booking.cancelled", entityId: "b1", after: { refundReviewPaise: 390000, feePaise: 10000 } })).toMatchObject({
      userId: "c", title: "Booking cancelled", body: "Your Creta booking is cancelled. ₹3,900 will come back to you, after the ₹100 late cancellation fee. We tell you when it is sent.",
    });
  });
  it.each([
    [{ refundRequestedPaise: 5000 }, "₹50 will come back"], [{ manualRefundDuePaise: 5000 }, "₹50 will come back"], [{ refundPaise: 5050 }, "₹50.50 will come back"],
    [{ cancellationFeePaise: 10000, feeStatus: "due" }, "A ₹100 late cancellation fee applies."],
  ])("reads each kind of cancel record: %o", (after, text) => expect(cancelMoneyText(after)).toContain(text));
  it("a waived fee or an unpaid booking mentions no money", async () => {
    expect(cancelMoneyText({ cancellationFeePaise: 10000, feeStatus: "waived" })).toBe("");
    expect((await send({ action: "booking.cancelled", entityId: "b1", after: { refundedPaise: 0 } }))?.body).toBe("Your Creta booking is cancelled. Rebook whenever it suits you.");
  });
  it("one of several joined bookings: names the service and says the rest goes ahead", async () => {
    expect(await send({ action: "booking.cancelled", entityId: "b1", metadata: { visitId: "z" }, after: { feeStatus: "none" } })).toMatchObject({ title: "One service cancelled", body: "Wash & Wax for your Creta is cancelled. The rest goes ahead.", entityId: "b1" });
    expect(await send({ action: "visit.serviceCancelled", entityId: "z", after: { jobId: "j1", feePaise: 0, returnReviewPaise: 120000 } })).toMatchObject({ body: "Wash & Wax for your Creta is cancelled. The rest goes ahead. ₹1,200 will come back to you. We tell you when it is sent." });
  });
  it("the last joined booking does not promise that anything else goes ahead", async () => {
    const all = structuredClone(seed); all.jobs.j2.status = "CANCELLED";
    expect(await send({ action: "booking.cancelled", entityId: "b1", metadata: { visitId: "z" }, after: {} }, all)).toMatchObject({ title: "Booking cancelled", body: "Wash & Wax for your Creta is cancelled." });
  });
  it("online refund and money handed back read differently, and only once the money moved", async () => {
    expect(await send({ action: "payment.refunded", entityType: "Payment", entityId: "p", after: { amountPaise: 390000, refundAmount: 500000, providerRefundId: "rfnd_1" } })).toMatchObject({ userId: "c", type: "refund_sent", title: "Refund sent", entityId: "b1", body: expect.stringContaining("₹3,900 is on its way") });
    expect(await send({ action: "payment.offline_returned", entityType: "Payment", entityId: "receipts_j1", after: { amountPaise: 120000 }, metadata: { customerId: "c", bookingId: "b1" } })).toMatchObject({ title: "Money returned", body: "We returned ₹1,200 to you." });
    expect(await send({ action: "payment.refund_requested", entityType: "Booking", entityId: "b1", after: {} })).toBeNull();
  });
  it("a store refund keeps its own message, and another studio's record is never read out", async () => {
    expect(await send({ action: "payment.refunded", entityType: "Payment", entityId: "p", after: { amountPaise: 100 }, metadata: { storeOrder: "12" } })).toBeNull();
    expect(await send({ action: "payment.refunded", entityType: "Payment", entityId: "p", tenantId: "other", after: { amountPaise: 100 } })).toBeNull();
  });
});
