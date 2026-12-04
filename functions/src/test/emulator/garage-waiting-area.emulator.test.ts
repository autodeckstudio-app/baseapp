/**
 * Garage inspection waiting area (owner flow, 3 Dec 2026): a car in for inspection waits with no bay. It is quoted
 * there, and only a car whose quote the customer approved is moved into a garage bay. Cars still waiting for approval
 * do not block approved cars behind them.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { Booking, ServiceJob, StudioConfig } from "@autodeck/core";
import { createWalkinJob } from "../../functions/job/createWalkinJob.js";
import { standbyBooking } from "../../functions/job/standbyBooking.js";
import { submitQuoteDraft, decideQuoteDraft } from "../../functions/booking/garageQuote.js";
import { respondToBookingQuote } from "../../functions/booking/respondToBookingQuote.js";

const db = getFirestore();
const T = "garage-wait-tenant";
const S = `garage-wait-studio-${Date.now()}`;
let seq = 0;
const uid = (p: string) => `${p}-${Date.now()}-${++seq}`;
const studioAuth = (u: string) => ({ uid: u, token: { role: "studio", tenantId: T, studioId: S } });
const adminAuth = (u: string) => ({ uid: u, token: { role: "admin", tenantId: T, studioId: null } });
const customerAuth = (u: string) => ({ uid: u, token: { role: "customer", tenantId: T, studioId: null } });
const BAY = `${S}-garage-1`;

async function seed() {
  const now = new Date().toISOString();
  const allDays = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d as 0, open: "00:00", close: "23:59", closed: false }));
  await db.collection("studioConfig").doc(S).set({
    id: S, tenantId: T, studioId: S, name: "Garage wait test", timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 18, taxDescription: "GST 18%",
    operatingHours: allDays, holidays: [], vehiclePlateRegex: ".*", slotIntervalMinutes: 30, maxAdvanceBookingDays: 30, cancellationWindowHours: 24,
    bays: [{ id: BAY, tenantId: T, studioId: S, name: "Garage Bay 1", bayType: "general", active: true }],
    updatedAt: now,
  } as unknown as StudioConfig);
  const service = (id: string, priceOnRequest: boolean) => ({
    id, tenantId: T, name: id, category: "garage", brand: null, description: "Garage work.",
    basePrice: priceOnRequest ? 0 : 150000, priceOnRequest, currency: "INR", estimatedDurationMinutes: 60, warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null,
    vehicleCategoryPricing: [], requiredBayType: "general", membershipWashEligible: false, active: true, displayOrder: 0, createdAt: now, updatedAt: now,
  });
  await db.collection("services").doc("wait-repairs").set(service("wait-repairs", true));
  await db.collection("services").doc("wait-oil-change").set(service("wait-oil-change", false));
}

async function car() {
  const now = new Date().toISOString();
  const customerId = uid("cust");
  await db.collection("customers").doc(customerId).set({ id: customerId, tenantId: T, authUid: customerId, name: "Waiting Customer", phone: "+919800000001", notificationPrefs: { push: false, quietMode: false }, createdAt: now, updatedAt: now, deletedAt: null });
  const vehicleId = uid("veh");
  await db.collection("vehicles").doc(vehicleId).set({ id: vehicleId, tenantId: T, ownerId: customerId, registrationNumber: "GJ01WA" + String(seq).padStart(4, "0"), make: "Maruti", model: "Swift", year: 2022, color: "Red", category: "hatchback", photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null });
  return { customerId, vehicleId };
}
async function waitingWalkIn(serviceId = "wait-repairs") {
  const { customerId, vehicleId } = await car();
  const res = await createWalkinJob.run({ data: { serviceId, vehicleId, vehicleCategory: "hatchback", waitingArea: true, customerId, studioId: S }, auth: studioAuth(uid("staff")) } as never) as { job: ServiceJob };
  return { job: res.job, bookingId: res.job.bookingId!, customerId };
}
const job = async (id: string) => (await db.collection("jobs").doc(id).get()).data() as ServiceJob;
const booking = async (id: string) => (await db.collection("bookings").doc(id).get()).data() as Booking;

async function quoteAndApprove(bookingId: string, customerId: string) {
  const staff = studioAuth(uid("staff"));
  await submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines: [{ kind: "labour", label: "Clutch plate replacement", amountPaise: 900000 }], findings: "Clutch slipping." }, auth: staff } as never);
  await decideQuoteDraft.run({ data: { bookingId, revision: 1, decision: "send" }, auth: adminAuth(uid("office")) } as never);
  const b = await booking(bookingId);
  await respondToBookingQuote.run({ data: { bookingId, expectedTotalPaise: b.totalAmount, expectedUpdatedAt: b.updatedAt }, auth: customerAuth(customerId) } as never);
}

describe("garage inspection waiting area", () => {
  beforeAll(seed);

  it("a car in for inspection waits with no bay and is quoted there", async () => {
    const { job: j, bookingId } = await waitingWalkIn();
    expect(j.status).toBe("STANDBY");
    expect(j.bayId).toBe("");
    expect(j.standbyArrivedAt).toBeTruthy();
    const b = await booking(bookingId);
    expect(b.bayId).toBe("");
    expect(b.quoteStatus).toBe("requested");
    const audit = await db.collection("auditLog").where("entityId", "==", j.id).where("action", "==", "job.walkin_created").get();
    expect(audit.docs[0]?.data()["after"]).toMatchObject({ bayId: null, waitingArea: true });
  });

  it("fixed-price work cannot wait for a quote, and a request needs exactly one of bay or waiting area", async () => {
    await expect(waitingWalkIn("wait-oil-change")).rejects.toThrow(/priced by quote/);
    const { customerId, vehicleId } = await car();
    await expect(createWalkinJob.run({ data: { serviceId: "wait-repairs", vehicleId, vehicleCategory: "hatchback", bayId: BAY, waitingArea: true, customerId, studioId: S }, auth: studioAuth(uid("staff")) } as never)).rejects.toThrow();
    await expect(createWalkinJob.run({ data: { serviceId: "wait-repairs", vehicleId, vehicleCategory: "hatchback", customerId, studioId: S }, auth: studioAuth(uid("staff")) } as never)).rejects.toThrow();
  });

  it("only an approved car moves into a bay, and cars still waiting for approval do not block it", async () => {
    const first = await waitingWalkIn(); // arrives first, quote not approved
    const second = await waitingWalkIn();
    const staff = studioAuth(uid("staff"));
    await expect(standbyBooking.run({ data: { jobId: second.job.id, action: "admit", bayId: BAY }, auth: staff } as never)).rejects.toThrow(/approve the quote/);
    await quoteAndApprove(second.bookingId, second.customerId);
    await standbyBooking.run({ data: { jobId: second.job.id, action: "admit", bayId: BAY }, auth: staff } as never);
    const admitted = await job(second.job.id);
    expect(admitted.status).toBe("VEHICLE_RECEIVED");
    expect(admitted.bayId).toBe(BAY);
    expect((await job(first.job.id)).status).toBe("STANDBY");
  });
});
