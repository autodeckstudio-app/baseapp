/**
 * QOR audit (8 Dec 2026): quote-on-request walk-ins end to end, edge cases. Garage quotation (owner flow, 2 Dec 2026): staff fill the quote on an inspection job, the office
 * approves it (which sends it to the customer), the customer approves, and the job continues as work.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { Booking, QuoteDraft, ServiceJob, StudioConfig } from "@autodeck/core";
import { createWalkinJob } from "../../functions/job/createWalkinJob.js";
import { submitQuoteDraft, decideQuoteDraft, officeAnswerQuote } from "../../functions/booking/garageQuote.js";
import { respondToBookingQuote } from "../../functions/booking/respondToBookingQuote.js";
import { setJobPrices } from "../../functions/job/setJobPrices.js";
import { recordManualPayment } from "../../functions/payment/recordManualPayment.js";
import { cancelWalkinJob } from "../../functions/job/cancelWalkinJob.js";
import { createApproval } from "../../functions/approval/createApproval.js";
import { stageFixture as advanceJobStatus } from "./stage-fixture.js";

const db = getFirestore();
const T = "qor-tenant";
const S = `qor-studio-${Date.now()}`; // fresh bays on every run
let seq = 0;
const uid = (p: string) => `${p}-${Date.now()}-${++seq}`;
const studioAuth = (u: string, studioId = S) => ({ uid: u, token: { role: "studio", tenantId: T, studioId } });
const adminAuth = (u: string) => ({ uid: u, token: { role: "admin", tenantId: T, studioId: null } });
const customerAuth = (u: string) => ({ uid: u, token: { role: "customer", tenantId: T, studioId: null } });

const lines = [
  { kind: "part" as const, label: "Front brake pads", amountPaise: 250000 },
  { kind: "labour" as const, label: "Fitting and bleed", amountPaise: 80000 },
];

async function seed() {
  const now = new Date().toISOString();
  const allDays = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d as 0, open: "00:00", close: "23:59", closed: false }));
  const config = {
    id: S, tenantId: T, studioId: S, name: "Garage test", timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 18, taxDescription: "GST 18%",
    operatingHours: allDays, holidays: [], vehiclePlateRegex: ".*", slotIntervalMinutes: 30, maxAdvanceBookingDays: 30, cancellationWindowHours: 24,
    bays: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16].map((n) => ({ id: `${S}-garage-${n}`, tenantId: T, studioId: S, name: `Garage Bay ${n}`, bayType: "general", active: true })),
    updatedAt: now,
  } as unknown as StudioConfig;
  await db.collection("studioConfig").doc(S).set(config);
  await db.collection("services").doc("garage-repairs").set({
    id: "garage-repairs", tenantId: T, name: "Repairs (inspection first)", category: "garage", brand: null, description: "Inspect, then quote.",
    basePrice: 0, priceOnRequest: true, currency: "INR", estimatedDurationMinutes: 60, warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null,
    vehicleCategoryPricing: [], requiredBayType: "general", membershipWashEligible: false, active: true, displayOrder: 0, createdAt: now, updatedAt: now,
  });
}

let bay = 0;
async function walkIn() {
  const now = new Date().toISOString();
  const customerId = uid("cust");
  await db.collection("customers").doc(customerId).set({ id: customerId, tenantId: T, authUid: customerId, name: "Garage Customer", phone: "+919800000000", notificationPrefs: { push: false, quietMode: false }, createdAt: now, updatedAt: now, deletedAt: null });
  const vehicleId = uid("veh");
  await db.collection("vehicles").doc(vehicleId).set({ id: vehicleId, tenantId: T, ownerId: customerId, registrationNumber: "GJ01AB" + String(seq).padStart(4, "0"), make: "Hyundai", model: "Creta", year: 2023, color: "White", category: "suv", photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null });
  const res = await createWalkinJob.run({ data: { serviceId: "garage-repairs", vehicleId, vehicleCategory: "suv", bayId: `${S}-garage-${++bay}`, customerId, studioId: S }, auth: studioAuth(uid("staff")) } as never) as { job: ServiceJob };
  return { job: res.job, bookingId: res.job.bookingId!, customerId };
}
const booking = async (id: string) => (await db.collection("bookings").doc(id).get()).data() as Booking;
const draft = async (id: string) => (await db.collection("quoteDrafts").doc(id).get()).data() as QuoteDraft;


const lines2 = lines;
const status = async (id: string) => ((await db.collection("jobs").doc(id).get()).data() as ServiceJob);
const priceCall = (auth: unknown, data: unknown) => setJobPrices.run({ data, auth } as never);
const payCall = (auth: unknown, data: unknown) => recordManualPayment.run({ data, auth } as never);

describe("QOR walk-in end to end and edge cases", () => {
  beforeAll(seed);

  it("A. staff prices a requested walk-in, then records cash for exactly that amount", async () => {
    const { job, bookingId } = await walkIn();
    const staff = studioAuth(uid("staff"));
    await priceCall(staff, { jobId: job.id, mainPaise: 590000, reason: "verbal price for brake work" });
    expect((await booking(bookingId)).totalAmount).toBe(590000);
    expect((await booking(bookingId)).quoteStatus).toBe("approved");
    await advanceJobStatus.run({ data: { jobId: job.id }, auth: staff } as never);
    await payCall(staff, { jobId: job.id, method: "cash" });
    const j = await status(job.id);
    expect(j.paymentStatus).toBe("paid");
    const pays = await db.collection("payments").where("jobId", "==", job.id).get();
    expect(pays.size).toBe(1);
    expect(pays.docs[0]!.data()["amount"]).toBe(j.totalAmount);
  });

  it("B. zero price: a requested walk-in with no price cannot be paid as Rs 0, and Save prices refuses 0", async () => {
    const { job } = await walkIn();
    const staff = studioAuth(uid("staff"));
    await expect(payCall(staff, { jobId: job.id, method: "cash" })).rejects.toThrow();
    await expect(priceCall(staff, { jobId: job.id, mainPaise: 0, reason: "zero should not work" })).rejects.toThrow();
    expect((await status(job.id)).paymentStatus).toBe("unpaid");
  });

  it("C. staff can fix a typo in the price they just saved (before any payment)", async () => {
    const { job } = await walkIn();
    const staff = studioAuth(uid("staff"));
    await priceCall(staff, { jobId: job.id, mainPaise: 590000, reason: "first price entered" });
    await priceCall(staff, { jobId: job.id, mainPaise: 550000, reason: "corrected typo in price" });
    expect((await status(job.id)).totalAmount).toBe(550000);
  });

  it("D. price change after the customer approved the office quote is refused, extra work is the way", async () => {
    const office = adminAuth(uid("office"));
    const { job, bookingId, customerId } = await walkIn();
    const staff = studioAuth(uid("staff"));
    await submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines: lines2, findings: "Pads worn." }, auth: staff } as never);
    await decideQuoteDraft.run({ data: { bookingId, revision: 1, decision: "send" }, auth: office } as never);
    const b = await booking(bookingId);
    await expect(priceCall(staff, { jobId: job.id, mainPaise: 100000, reason: "change while quote out" })).rejects.toThrow();
    await respondToBookingQuote.run({ data: { bookingId, expectedTotalPaise: b.totalAmount, expectedUpdatedAt: b.updatedAt }, auth: customerAuth(customerId) } as never);
    await expect(priceCall(staff, { jobId: job.id, mainPaise: 100000, reason: "change after approval" })).rejects.toThrow();
    expect((await booking(bookingId)).totalAmount).toBe(b.totalAmount);
    // admin cannot either
    await expect(priceCall(office, { jobId: job.id, mainPaise: 100000, reason: "admin change after approval" })).rejects.toThrow();
  });

  it("E. cancel: a walk-in that only has a requested quote can be cancelled from the staff app", async () => {
    const { job } = await walkIn();
    const staff = studioAuth(uid("staff"));
    await cancelWalkinJob.run({ data: { jobId: job.id, reason: "customer left before inspection" }, auth: staff } as never);
    expect((await status(job.id)).status).toBe("CANCELLED");
  });

  it("F. cancel after the quote was sent but before the customer answered", async () => {
    const office = adminAuth(uid("office"));
    const { job, bookingId } = await walkIn();
    const staff = studioAuth(uid("staff"));
    await submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines: lines2, findings: "Pads worn." }, auth: staff } as never);
    await decideQuoteDraft.run({ data: { bookingId, revision: 1, decision: "send" }, auth: office } as never);
    await cancelWalkinJob.run({ data: { jobId: job.id, reason: "customer declined by phone" }, auth: staff } as never);
    expect((await status(job.id)).status).toBe("CANCELLED");
    expect(["declined", "quoted", "cancelled"]).toContain((await booking(bookingId)).quoteStatus as string);
  });

  it("G. a declined quote cannot be paid and its walk-in can be closed", async () => {
    const office = adminAuth(uid("office"));
    const { job, bookingId } = await walkIn();
    const staff = studioAuth(uid("staff"));
    await submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines: lines2, findings: "Pads worn." }, auth: staff } as never);
    await decideQuoteDraft.run({ data: { bookingId, revision: 1, decision: "send" }, auth: office } as never);
    const b = await booking(bookingId);
    await officeAnswerQuote.run({ data: { bookingId, expectedTotalPaise: b.totalAmount, expectedUpdatedAt: b.updatedAt, decision: "declined", channel: "phone", note: "said no" }, auth: office } as never);
    await expect(payCall(staff, { jobId: job.id, method: "cash" })).rejects.toThrow();
    await cancelWalkinJob.run({ data: { jobId: job.id, reason: "quote declined by customer" }, auth: staff } as never);
    expect((await status(job.id)).status).toBe("CANCELLED");
  });

  it("H. a per-job price edit never touches the service catalogue", async () => {
    const before = (await db.collection("services").doc("garage-repairs").get()).data();
    const { job, bookingId } = await walkIn();
    await priceCall(studioAuth(uid("staff")), { jobId: job.id, mainPaise: 777700, reason: "one-off price for this car" });
    const after = (await db.collection("services").doc("garage-repairs").get()).data();
    expect(after).toEqual(before);
    expect((await booking(bookingId)).totalAmount).toBe(777700);
    // another job on the same service still starts from the catalogue (unpriced)
    const other = await walkIn();
    expect((await status(other.job.id)).totalAmount).toBe(0);
  });

  it("I. a job started by admin is visible to staff of that studio and to the customer, with the same price", async () => {
    const now = new Date().toISOString();
    const customerId = uid("cust");
    await db.collection("customers").doc(customerId).set({ id: customerId, tenantId: T, authUid: customerId, name: "Admin Started", phone: "+919800000001", notificationPrefs: { push: false, quietMode: false }, createdAt: now, updatedAt: now, deletedAt: null });
    const vehicleId = uid("veh");
    await db.collection("vehicles").doc(vehicleId).set({ id: vehicleId, tenantId: T, ownerId: customerId, registrationNumber: "GJ01AD" + String(++seq).padStart(4, "0"), make: "Hyundai", model: "Creta", year: 2023, color: "White", category: "suv", photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null });
    const res = await createWalkinJob.run({ data: { serviceId: "garage-repairs", vehicleId, vehicleCategory: "suv", bayId: `${S}-garage-${++bay}`, customerId, studioId: S }, auth: adminAuth(uid("admin")) } as never) as { job: ServiceJob };
    const staffView = await db.collection("jobs").where("tenantId", "==", T).where("studioId", "==", S).where("customerId", "==", customerId).get();
    expect(staffView.size).toBe(1);
    expect(staffView.docs[0]!.data()["customerId"]).toBe(customerId);
    const b = await booking(res.job.bookingId!);
    expect(b.customerId).toBe(customerId);
    expect(b.quoteStatus).toBe("requested");
    await priceCall(studioAuth(uid("staff")), { jobId: res.job.id, mainPaise: 120000, reason: "staff prices admin-started job" });
    expect((await booking(res.job.bookingId!)).totalAmount).toBe(120000);
  });
});
