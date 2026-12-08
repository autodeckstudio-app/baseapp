/**
 * setJobPrices: staff/admin price edit, allowed only before any payment or
 * invoice exists. Run with: pnpm test:emulator (Firestore emulator).
 */
import { describe, it, expect, beforeEach } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { setJobPrices } from "../../functions/job/setJobPrices.js";

const db = getFirestore();
const T = "sjp-tenant", S = "sjp-studio";
const studio = (studioId = S) => ({ uid: "staff-1", token: { role: "studio", tenantId: T, studioId } });
const admin = () => ({ uid: "admin-1", token: { role: "admin", tenantId: T, studioId: null } });
const customer = () => ({ uid: "cust-1", token: { role: "customer", tenantId: T, studioId: null } });

const pb = {
  vehicleCategory: "suv", basePrice: 100000, scopeAdjustment: 0, addOns: [{ id: "svc-b", name: "Vacuum", price: 20000 }],
  subtotal: 120000, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0,
  taxRatePercent: 0, taxDescription: "No tax", tax: 0, total: 120000, currency: "INR",
};
let n = 0;
async function seed(over: { job?: Record<string, unknown>; booking?: Record<string, unknown> } = {}) {
  n += 1;
  const jobId = `sjp-job-${Date.now()}-${n}`, bookingId = `sjp-booking-${Date.now()}-${n}`;
  const lines = [{ serviceId: "svc-a", name: "Wash", price: 100000, durationMinutes: 60 }, { serviceId: "svc-b", name: "Vacuum", price: 20000, durationMinutes: 15 }];
  await db.collection("jobs").doc(jobId).set({ id: jobId, tenantId: T, studioId: S, bookingId, customerId: "cust-1", vehicleId: "veh-1", serviceId: "svc-a", status: "IN_PROGRESS", statusHistory: [], additionalWorkDelta: 0, priceBreakdown: pb, totalAmount: 120000, paymentStatus: "unpaid", lines, ...over.job });
  await db.collection("bookings").doc(bookingId).set({ id: bookingId, tenantId: T, customerId: "cust-1", status: "CONFIRMED", priceBreakdown: pb, totalAmount: 120000, lines, membershipDiscountApplied: false, ...over.booking });
  return { jobId, bookingId };
}
const call = (auth: unknown, data: unknown) => setJobPrices.run({ data, auth } as never);

describe("setJobPrices", () => {
  beforeEach(() => { n += 0; });

  it("staff can change the main price; job, booking and audit log agree", async () => {
    const { jobId, bookingId } = await seed();
    await call(studio(), { jobId, mainPaise: 150000, reason: "customer asked for more work" });
    const job = (await db.collection("jobs").doc(jobId).get()).data()!;
    const booking = (await db.collection("bookings").doc(bookingId).get()).data()!;
    expect(job["totalAmount"]).toBe(170000);
    expect(job["priceBreakdown"].total).toBe(170000);
    expect(job["lines"][0].price).toBe(150000);
    expect(booking["totalAmount"]).toBe(170000);
    expect(booking["priceBreakdown"].subtotal).toBe(170000);
    const logs = await db.collection("auditLog").where("entityId", "==", jobId).get();
    const log = logs.docs.map((d) => d.data()).find((l) => l["action"] === "job.price_overridden")!;
    expect(log["metadata"].reason).toBe("customer asked for more work");
    expect(log["metadata"].changes[0]).toEqual({ label: "Main service", fromPaise: 100000, toPaise: 150000 });
  });

  it("can lower an add-on and edit an approved extra", async () => {
    const { jobId } = await seed({ job: { additionalWorkDelta: 60000, totalAmount: 180000 } });
    await db.collection("approvals").doc("ap-x").set({ id: "ap-x", jobId, tenantId: T, studioId: S, customerId: "cust-1", vehicleId: "veh-1", status: "approved", quantity: 2, unitPrice: 30000, priceImpact: 60000, originalAmount: 120000, newTotal: 180000, serviceName: "Polish" });
    await call(admin(), { jobId, addOns: [{ id: "svc-b", pricePaise: 5000 }], extras: [{ approvalId: "ap-x", unitPaise: 10000 }], reason: "goodwill discount" });
    const job = (await db.collection("jobs").doc(jobId).get()).data()!;
    expect(job["additionalWorkDelta"]).toBe(20000);
    expect(job["totalAmount"]).toBe(105000 + 20000);
    expect((await db.collection("approvals").doc("ap-x").get()).data()!["priceImpact"]).toBe(20000);
  });

  it("is blocked once a payment, receipt or invoice exists, or the job is paid", async () => {
    for (const make of [
      async (jobId: string, bookingId: string) => { await db.collection("payments").doc(`p-${jobId}`).set({ id: `p-${jobId}`, jobId, bookingId, status: "completed", amount: 1000 }); },
      async (jobId: string) => { await db.collection("offlineReceipts").doc(`r-${jobId}`).set({ jobId }); },
      async (jobId: string) => { await db.collection("invoices").doc(`i-${jobId}`).set({ jobId, status: "issued" }); },
      async (jobId: string) => { await db.collection("jobs").doc(jobId).update({ paymentStatus: "partial" }); },
    ]) {
      const { jobId, bookingId } = await seed();
      await make(jobId, bookingId);
      await expect(call(studio(), { jobId, mainPaise: 150000, reason: "try after payment" })).rejects.toThrow();
      expect((await db.collection("jobs").doc(jobId).get()).data()!["totalAmount"]).toBe(120000);
    }
  });

  it("is blocked for quote-approved and office-quoted bookings and for membership discounts", async () => {
    const q = await seed({ booking: { priceOnRequest: true, quoteStatus: "approved" } });
    await expect(call(studio(), { jobId: q.jobId, mainPaise: 1000, reason: "no quote edits" })).rejects.toThrow();
    const o = await seed({ booking: { priceOnRequest: true, quoteStatus: "quoted" } });
    await expect(call(studio(), { jobId: o.jobId, mainPaise: 1000, reason: "office quote in flight" })).rejects.toThrow();
    const m = await seed({ booking: { membershipDiscountApplied: true } });
    await expect(call(studio(), { jobId: m.jobId, mainPaise: 1000, reason: "no member edits" })).rejects.toThrow();
  });

  it("prices a walk-in whose quote is only requested, settling the quote", async () => {
    // 8 Dec 2026 incident: a walk-in on a quote-on-request service could not
    // be priced by staff (Save prices failed, total stayed 0, no payment).
    const brakeLine = [{ serviceId: "svc-a", name: "Brake Pads", price: 0, durationMinutes: 60 }];
    const zeroPb = { ...pb, basePrice: 0, subtotal: 0, addOns: [], total: 0 };
    const { jobId, bookingId } = await seed({ job: { priceBreakdown: zeroPb, totalAmount: 0, lines: brakeLine }, booking: { priceOnRequest: true, quoteStatus: "requested", priceBreakdown: zeroPb, totalAmount: 0, lines: brakeLine } });
    await call(studio(), { jobId, mainPaise: 590000, reason: "verbal price for brake work" });
    const job = (await db.collection("jobs").doc(jobId).get()).data()!;
    const booking = (await db.collection("bookings").doc(bookingId).get()).data()!;
    expect(job["totalAmount"]).toBe(590000);
    expect(booking["totalAmount"]).toBe(590000);
    expect(booking["quoteStatus"]).toBe("approved");
    expect(typeof booking["quoteRespondedAt"]).toBe("string");
  });

  it("rejects customers, other studios, bad input and a no-op", async () => {
    const { jobId } = await seed();
    await expect(call(customer(), { jobId, mainPaise: 1000, reason: "customer cannot" })).rejects.toThrow();
    await expect(call(studio("other-studio"), { jobId, mainPaise: 1000, reason: "wrong studio" })).rejects.toThrow();
    await expect(call(studio(), { jobId, mainPaise: 10.5, reason: "fractions" })).rejects.toThrow();
    await expect(call(studio(), { jobId, mainPaise: 100000, reason: "same price" })).rejects.toThrow();
    await expect(call(studio(), { jobId, mainPaise: 5000, reason: "x" })).rejects.toThrow();
    expect((await db.collection("jobs").doc(jobId).get()).data()!["totalAmount"]).toBe(120000);
  });

  const seedPartial = async (over: { settlement?: Record<string, unknown>; receipts?: Record<string, unknown>[] } = {}) => {
    const seeded = await seed({ job: { paymentStatus: "partial", offlineSettlement: { appliedPaise: 100000, officeReturnDuePaise: 0, receiptCount: 1, ...over.settlement } } });
    const receipts = over.receipts ?? [{ appliedPaise: 100000, officeReturnDuePaise: 0 }];
    for (const [i, r] of receipts.entries()) {
      await db.collection("offlineReceipts").doc(`r-${seeded.jobId}-${i}`).set({ id: `r-${seeded.jobId}-${i}`, jobId: seeded.jobId, bookingId: seeded.bookingId, tenantId: T, studioId: S, customerId: "cust-1", method: "cash", receivedPaise: (r["appliedPaise"] as number) + ((r["officeReturnDuePaise"] as number) ?? 0), ...r });
    }
    await db.collection("bookings").doc(seeded.bookingId).update({ paymentStatus: "partial" });
    return seeded;
  };

  it("can raise the price after a partial receipt payment; the paid amount never changes", async () => {
    const { jobId, bookingId } = await seedPartial();
    await call(studio(), { jobId, mainPaise: 150000, reason: "extra work found during service" });
    const job = (await db.collection("jobs").doc(jobId).get()).data()!;
    expect(job["totalAmount"]).toBe(170000);
    expect(job["paymentStatus"]).toBe("partial");
    expect(job["offlineSettlement"].appliedPaise).toBe(100000);
    expect((await db.collection("bookings").doc(bookingId).get()).data()!["totalAmount"]).toBe(170000);
    const logs = await db.collection("auditLog").where("entityId", "==", jobId).get();
    const log = logs.docs.map((d) => d.data()).find((l) => l["action"] === "job.price_overridden")!;
    expect(log["metadata"].mode).toBe("raise_after_partial_payment");
    expect(log["metadata"].paidPaise).toBe(100000);
    expect(log["metadata"].balanceDuePaise).toBe(70000);
  });

  it("never lowers a price after a partial payment, not even above the paid amount", async () => {
    const { jobId } = await seedPartial();
    await expect(call(studio(), { jobId, mainPaise: 90000, reason: "still above paid" })).rejects.toThrow();
    await expect(call(studio(), { jobId, mainPaise: 50000, reason: "below paid" })).rejects.toThrow();
    expect((await db.collection("jobs").doc(jobId).get()).data()!["totalAmount"]).toBe(120000);
  });

  it("stays blocked after a partial payment when receipts do not reconcile, money is owed back, or an invoice exists", async () => {
    const bad1 = await seedPartial({ settlement: { receiptCount: 2 } });
    await expect(call(studio(), { jobId: bad1.jobId, mainPaise: 150000, reason: "count mismatch" })).rejects.toThrow();
    const bad2 = await seedPartial({ settlement: { appliedPaise: 90000 } });
    await expect(call(studio(), { jobId: bad2.jobId, mainPaise: 150000, reason: "applied mismatch" })).rejects.toThrow();
    const bad3 = await seedPartial({ settlement: { appliedPaise: 95000, officeReturnDuePaise: 5000 }, receipts: [{ appliedPaise: 95000, officeReturnDuePaise: 5000 }] });
    await expect(call(studio(), { jobId: bad3.jobId, mainPaise: 150000, reason: "return due" })).rejects.toThrow();
    const bad4 = await seedPartial();
    await db.collection("invoices").doc(`i-${bad4.jobId}`).set({ jobId: bad4.jobId, status: "issued" });
    await expect(call(studio(), { jobId: bad4.jobId, mainPaise: 150000, reason: "invoice issued" })).rejects.toThrow();
  });
});
