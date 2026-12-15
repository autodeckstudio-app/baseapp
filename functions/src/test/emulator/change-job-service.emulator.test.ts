/**
 * changeJobService: studio/admin swap the main service on one job before any
 * work, payment or invoice exists. Run with: pnpm test:emulator.
 */
import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { changeJobService } from "../../functions/job/changeJobService.js";
import { onAuditLogCreated } from "../../functions/notification/onAuditLogCreated.js";

const db = getFirestore();
const T = "cjs-tenant", S = "cjs-studio";
const studio = (studioId = S) => ({ uid: "cjs-staff-1", token: { role: "studio", tenantId: T, studioId } });
const admin = () => ({ uid: "cjs-admin-1", token: { role: "admin", tenantId: T, studioId: null } });
const customer = () => ({ uid: "cjs-cust-1", token: { role: "customer", tenantId: T, studioId: null } });
const call = (auth: unknown, data: unknown) => changeJobService.run({ data, auth } as never);

const svc = (id: string, over: Record<string, unknown> = {}) => ({
  id, tenantId: T, name: id, category: "washing", basePrice: 50000, currency: "INR", estimatedDurationMinutes: 60,
  requiredBayType: "wash", vehicleCategoryPricing: [], active: true, ...over,
});
const SERVICES = {
  "cjs-wash": svc("cjs-wash", { name: "Express wash" }),
  "cjs-foam": svc("cjs-foam", { name: "Foam wash", basePrice: 80000, estimatedDurationMinutes: 90 }),
  "cjs-ceramic": svc("cjs-ceramic", { name: "Ceramic coating", category: "ceramic", basePrice: 1500000, estimatedDurationMinutes: 240, requiredBayType: "protection" }),
  "cjs-quote": svc("cjs-quote", { name: "Dent repair", priceOnRequest: true }),
  "cjs-off": svc("cjs-off", { name: "Old wash", active: false }),
};
const pb = {
  vehicleCategory: "sedan", basePrice: 50000, scopeAdjustment: 0, addOns: [],
  subtotal: 50000, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0,
  taxRatePercent: 0, taxDescription: "No tax", tax: 0, total: 50000, currency: "INR",
};
const UPDATED = "2027-01-05T05:00:00.000Z";
const START = "2027-01-05T05:00:00.000Z"; // 10:30 IST
const END = "2027-01-05T06:00:00.000Z";

let n = 0;
const seeded: string[] = [];
async function seed(over: { job?: Record<string, unknown>; booking?: Record<string, unknown> | null } = {}) {
  n += 1;
  const jobId = `cjs-job-${Date.now()}-${n}`, bookingId = `cjs-booking-${Date.now()}-${n}`;
  const lines = [{ serviceId: "cjs-wash", name: "Express wash", price: 50000, durationMinutes: 60 }];
  const withBooking = over.booking !== null;
  seeded.push(jobId);
  await db.collection("jobs").doc(jobId).set({
    id: jobId, tenantId: T, studioId: S, bookingId: withBooking ? bookingId : null, customerId: "cjs-cust-1", vehicleId: "cjs-veh-1",
    serviceId: "cjs-wash", lines, bayId: "cjs-wash-bay", status: "VEHICLE_RECEIVED", statusHistory: [], scheduledAt: START, scheduledDate: "2027-01-05",
    estimatedEndAt: END, estimatedEndDate: "2027-01-05", estimatedDurationMinutes: 60, additionalWorkDelta: 0, priceBreakdown: pb, totalAmount: 50000,
    paymentStatus: "unpaid", isWalkIn: !withBooking, createdAt: UPDATED, updatedAt: UPDATED, sealedAt: null, ...over.job,
  });
  if (withBooking) {
    await db.collection("bookings").doc(bookingId).set({
      id: bookingId, tenantId: T, studioId: S, customerId: "cjs-cust-1", vehicleId: "cjs-veh-1", serviceId: "cjs-wash", lines, status: "CONFIRMED",
      scheduledAt: START, scheduledDate: "2027-01-05", scheduledTime: "10:30", estimatedEndAt: END, estimatedEndDate: "2027-01-05", estimatedEndTime: "11:30",
      durationMinutes: 60, bayId: "cjs-wash-bay", priceBreakdown: pb, totalAmount: 50000, membershipId: null, membershipDiscountApplied: false, membershipWashUsed: false,
      paymentStatus: "unpaid", ...over.booking,
    });
  }
  return { jobId, bookingId };
}
const job = async (id: string) => (await db.collection("jobs").doc(id).get()).data()!;
const input = (jobId: string, over: Record<string, unknown> = {}) => ({ jobId, serviceId: "cjs-foam", reason: "customer asked for foam wash", expectedUpdatedAt: UPDATED, ...over });
async function refused(jobId: string, message: string | RegExp, over: Record<string, unknown> = {}, auth: unknown = studio()) {
  await expect(call(auth, input(jobId, over))).rejects.toThrow(message);
  const j = await job(jobId);
  expect(j["serviceId"]).toBe("cjs-wash");
  expect(j["totalAmount"]).toBe(50000);
}

describe("changeJobService", () => {
  // One car per bay: close every seeded job so the next case starts with a free wash bay.
  afterEach(async () => { for (const id of seeded.splice(0)) await db.collection("jobs").doc(id).update({ status: "CANCELLED", bayReleasedAt: UPDATED, bayReleasedBy: "test" }); });

  beforeAll(async () => {
    await db.collection("studioConfig").doc(S).set({
      id: S, tenantId: T, studioId: S, name: "Change service studio", timezone: "Asia/Kolkata", currency: "INR",
      operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "09:00", close: "19:00", closed: false })), holidays: [],
      bays: [{ id: "cjs-wash-bay", tenantId: T, studioId: S, name: "Wash 1", bayType: "wash", active: true }, { id: "cjs-prot-bay", tenantId: T, studioId: S, name: "Protect 1", bayType: "protection", active: true }],
    });
    for (const [id, s] of Object.entries(SERVICES)) await db.collection("services").doc(id).set(s);
    await db.collection("vehicles").doc("cjs-veh-1").set({ id: "cjs-veh-1", tenantId: T, ownerId: "cjs-cust-1", make: "Honda", model: "City", registrationNumber: "GJ01AB1234" });
    await db.collection("catalogueSourcePriceBaselines").doc("cjs-sheet").set({ tenantId: T, rows: [{ serviceId: "cjs-foam", pricePaise: 80000 }] });
  });

  it("studio changes a walk-in before payment; job, booking and total move together, from the catalogue price", async () => {
    const { jobId, bookingId } = await seed();
    const out = await call(studio(), input(jobId));
    expect(out).toMatchObject({ jobId, serviceId: "cjs-foam", totalAmount: 80000 });
    const j = await job(jobId);
    const b = (await db.collection("bookings").doc(bookingId).get()).data()!;
    expect(j["serviceId"]).toBe("cjs-foam");
    expect(j["lines"]).toEqual([{ serviceId: "cjs-foam", name: "Foam wash", price: 80000, durationMinutes: 90 }]);
    expect(j["totalAmount"]).toBe(80000);
    expect(j["priceBreakdown"].total).toBe(80000);
    expect(j["estimatedDurationMinutes"]).toBe(90);
    expect(j["estimatedEndAt"]).toBe("2027-01-05T06:30:00.000Z");
    expect(j["updatedAt"]).not.toBe(UPDATED);
    expect(b["serviceId"]).toBe("cjs-foam");
    expect(b["totalAmount"]).toBe(80000);
    expect(b["priceBreakdown"].total).toBe(80000);
    expect(b["lines"]).toEqual(j["lines"]);
    expect(b["durationMinutes"]).toBe(90);
    expect(b["estimatedEndTime"]).toBe("12:00");
    expect(b["status"]).toBe("CONFIRMED");
    expect(b["paymentStatus"]).toBe("unpaid");
  });

  it("admin can set a typed price; the audit row carries the reason and both services", async () => {
    const { jobId } = await seed({ booking: null });
    await call(admin(), input(jobId, { pricePaise: 70000, reason: "agreed at the counter" }));
    expect((await job(jobId))["totalAmount"]).toBe(70000);
    const logs = await db.collection("auditLog").where("entityId", "==", jobId).get();
    const log = logs.docs.map((d) => d.data()).find((l) => l["action"] === "job.service_changed")!;
    expect(log["metadata"].reason).toBe("agreed at the counter");
    expect(log["metadata"].priceSource).toBe("typed");
    expect(log["before"]).toEqual({ serviceId: "cjs-wash", serviceName: "Express wash", totalAmount: 50000 });
    expect(log["after"]).toEqual({ serviceId: "cjs-foam", serviceName: "Foam wash", totalAmount: 70000 });
  });

  it("creates the customer notification and an office alert", async () => {
    const { jobId, bookingId } = await seed();
    await db.collection("employees").doc("cjs-admin-1").set({ id: "cjs-admin-1", authUid: "cjs-admin-1", tenantId: T, role: "admin", active: true });
    await call(studio(), input(jobId));
    const logDoc = (await db.collection("auditLog").where("entityId", "==", jobId).where("action", "==", "job.service_changed").get()).docs[0]!;
    await onAuditLogCreated.run({ data: logDoc, params: { logId: logDoc.id } } as never);
    const notice = (await db.collection("notifications").doc(logDoc.id).get()).data()!;
    expect(notice).toMatchObject({ userId: "cjs-cust-1", type: "service_changed", title: "Service updated", entityType: "Booking", entityId: bookingId });
    expect(notice["body"]).toContain("Foam wash");
    expect(notice["body"]).toContain("Express wash");
    expect(notice["body"]).toContain("₹800");
    const alerts = (await db.collection("notifications").where("auditLogId", "==", logDoc.id).get()).docs.map((d) => d.data()).filter((x) => x["userId"] !== "cjs-cust-1");
    expect(alerts.some((a) => String(a["title"]).startsWith(`Service changed on job ${jobId.slice(0, 8)}`) && String(a["body"]).includes("Reason: customer asked for foam wash"))).toBe(true);
  });

  it("is refused after a payment, a receipt or with partial payment status", async () => {
    const a = await seed();
    await db.collection("payments").doc(`p-${a.jobId}`).set({ id: `p-${a.jobId}`, jobId: a.jobId, bookingId: a.bookingId, status: "completed", amount: 50000 });
    await refused(a.jobId, "A payment already exists for this job. The service can only change before payment.");
    const b = await seed();
    await db.collection("offlineReceipts").doc(`r-${b.jobId}`).set({ jobId: b.jobId });
    await refused(b.jobId, /A payment already exists/);
    const c = await seed({ job: { paymentStatus: "partial" } });
    await refused(c.jobId, /A payment already exists/);
    // A failed attempt is not money taken.
    const d = await seed();
    await db.collection("payments").doc(`p-${d.jobId}`).set({ id: `p-${d.jobId}`, jobId: d.jobId, bookingId: d.bookingId, status: "failed", amount: 50000 });
    await call(studio(), input(d.jobId));
    expect((await job(d.jobId))["serviceId"]).toBe("cjs-foam");
  });

  it("is refused once an invoice exists", async () => {
    const a = await seed();
    await db.collection("invoices").doc(`i-${a.jobId}`).set({ jobId: a.jobId, status: "issued" });
    await refused(a.jobId, "This job already has an invoice. The service can only change before that.");
    const b = await seed({ job: { visitInvoiceId: "vi-1" } });
    await refused(b.jobId, /already has an invoice/);
  });

  it("is refused when the booking quote is approved or quoted", async () => {
    const a = await seed({ booking: { quoteStatus: "approved" } });
    await refused(a.jobId, "This booking has a customer-approved quote. Ask the office to review before changing the service.");
    const b = await seed({ booking: { quoteStatus: "quoted" } });
    await refused(b.jobId, /customer-approved quote/);
    const c = await seed({ booking: { requiresPriceApproval: true } });
    await refused(c.jobId, /customer-approved quote/);
  });

  it("is refused with a membership discount, gift or advance", async () => {
    const a = await seed({ job: { priceBreakdown: { ...pb, membershipDiscount: 5000, total: 45000 }, totalAmount: 45000 }, booking: null });
    await expect(call(studio(), input(a.jobId))).rejects.toThrow("Membership discounts are not editable here.");
    const b = await seed({ booking: { giftId: "gift-1" } });
    await refused(b.jobId, "This job has a gift, membership, advance or transport charge. Ask the office to review before changing the service.");
    const c = await seed({ booking: { advancePaymentId: "adv-1" } });
    await refused(c.jobId, /gift, membership, advance or transport/);
  });

  it("is refused when the bay type does not match the new service", async () => {
    const { jobId } = await seed();
    await refused(jobId, "Bay type 'wash' is not compatible with service requiring 'protection'. Move the car to a matching bay first.", { serviceId: "cjs-ceramic" });
  });

  it("is refused when the longer job would run into the next booking on the bay", async () => {
    const { jobId } = await seed();
    const otherId = `cjs-next-${Date.now()}`;
    await db.collection("jobs").doc(otherId).set({ id: otherId, tenantId: T, studioId: S, bayId: "cjs-wash-bay", status: "PENDING_VEHICLE", scheduledAt: "2027-01-05T06:15:00.000Z", estimatedEndAt: "2027-01-05T07:15:00.000Z", serviceId: "cjs-wash", bookingId: "b-next" });
    await refused(jobId, /into job cjs-next.*Move the car or that booking first/);
    await db.collection("jobs").doc(otherId).update({ status: "CANCELLED" });
  });

  it("is refused once work has started or the job is closed", async () => {
    for (const status of ["IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED", "CANCELLED"]) {
      const { jobId } = await seed({ job: { status } });
      await refused(jobId, "Work has started on this job. Cancel it and create a new job instead.");
    }
    const ticked = await seed({ job: { finalChecks: { "wash.exterior": { at: UPDATED, by: "x" } } } });
    await refused(ticked.jobId, /Work has started/);
    const recorded = await seed();
    await db.collection("jobPerformedWork").doc(recorded.jobId).set({ ledger: { revision: 1 } });
    await refused(recorded.jobId, /Work has started/);
  });

  it("is refused when the screen is stale", async () => {
    const { jobId } = await seed();
    await refused(jobId, "Job changed. Reload it before changing the service.", { expectedUpdatedAt: "2027-01-05T04:00:00.000Z" });
  });

  it("is refused for a job in a visit, and for pending added work", async () => {
    const a = await seed({ job: { visitId: "visit-1" } });
    await refused(a.jobId, "This job is part of a visit. The office changes it from the visit, not from the job.");
    const b = await seed();
    await db.collection("approvals").doc(`ap-${b.jobId}`).set({ id: `ap-${b.jobId}`, jobId: b.jobId, tenantId: T, status: "pending", priceImpact: 1000 });
    await refused(b.jobId, "Resolve pending additional work first.");
  });

  it("refuses the same service, unusable services, other studios and customers", async () => {
    const { jobId } = await seed();
    await refused(jobId, "That is already this job's service.", { serviceId: "cjs-wash" });
    await refused(jobId, /cannot be put on a job/, { serviceId: "cjs-quote" });
    await refused(jobId, /cannot be put on a job/, { serviceId: "cjs-off" });
    await refused(jobId, /cannot be put on a job/, { serviceId: "cjs-missing" });
    await refused(jobId, /different studio/, {}, studio("other-studio"));
    await refused(jobId, /./, {}, customer());
    await refused(jobId, /./, { totalAmount: 1 });
    await refused(jobId, /./, { reason: "x" });
  });

  it("never touches the catalogue or the price sheet", async () => {
    const before = await Promise.all(Object.keys(SERVICES).map(async (id) => (await db.collection("services").doc(id).get()).data()));
    const sheetBefore = (await db.collection("catalogueSourcePriceBaselines").doc("cjs-sheet").get()).data();
    const { jobId } = await seed();
    await call(studio(), input(jobId, { pricePaise: 99900 }));
    const after = await Promise.all(Object.keys(SERVICES).map(async (id) => (await db.collection("services").doc(id).get()).data()));
    expect(after).toEqual(before);
    expect((await db.collection("catalogueSourcePriceBaselines").doc("cjs-sheet").get()).data()).toEqual(sheetBefore);
  });
});
