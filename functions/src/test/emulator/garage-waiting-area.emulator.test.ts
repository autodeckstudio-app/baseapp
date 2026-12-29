/**
 * Garage inspection waiting area (owner flow, 3 Dec 2026; redefined 10 Dec 2026): a car in for inspection waits with
 * no bay and gets one quote record (plan step 5). Staff write the quote there, the office sends it, the customer says
 * yes or no, and the car leaves. A yes books the work as a new slot; the inspection visit never takes a bay.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { Booking, ServiceJob, StudioConfig } from "@autodeck/core";
import { createWalkinJob } from "../../functions/job/createWalkinJob.js";
import { standbyBooking } from "../../functions/job/standbyBooking.js";
import { submitQuoteDraft } from "../../functions/booking/garageQuote.js";
import { updateServiceQuote } from "../../functions/booking/serviceQuoteJourney.js";
import { cancelWalkinJob } from "../../functions/job/cancelWalkinJob.js";
import type { QuoteJourney } from "@autodeck/core";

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
  // Studio-only garage service (no customer menu): an inspected car can still be quoted on it.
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

const quote = async (id: string) => (await db.collection("serviceQuoteJourneys").doc(id).get()).data() as QuoteJourney;
let op = 0;
async function step(id: string, auth: unknown, command: Record<string, unknown>) {
  const q = await quote(id);
  return updateServiceQuote.run({ data: { id, operationId: `op-${++op}`, expectedVersion: q.version, command }, auth } as never);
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

  it("opens one quote record with the car already here, and the old booking quote is refused", async () => {
    const { job: j, bookingId } = await waitingWalkIn();
    const b = await booking(bookingId);
    expect(b.inspectionQuoteId).toBe(bookingId);
    expect(await quote(bookingId)).toMatchObject({ phase: "inspection_arrived", inspectionBookingId: bookingId, customerId: b.customerId, scope: { serviceId: "wait-repairs", vehicleId: b.vehicleId } });
    const audit = await db.collection("auditLog").where("entityId", "==", bookingId).where("action", "==", "serviceQuote.requested").get();
    expect(audit.docs[0]?.data()["metadata"]).toMatchObject({ source: "inspection", jobId: j.id });
    await expect(submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines: [{ kind: "labour", label: "Clutch", amountPaise: 900000 }], findings: "Slipping." }, auth: studioAuth(uid("staff")) } as never)).rejects.toThrow(/quote record/);
  });

  it("staff quote, office sends, customer says yes, the car is collected; the inspection never takes a bay", async () => {
    const { job: j, bookingId, customerId } = await waitingWalkIn();
    const lines = [{ kind: "part", label: "Clutch plate", amountPaise: 600000 }, { kind: "labour", label: "Fitting", amountPaise: 300000 }];
    await step(bookingId, studioAuth(uid("staff")), { kind: "draft", draftRevision: 0, lines, findings: "Clutch slipping.", mustOrder: true });
    // The team's lists follow the price: with the office, with the customer, then over.
    expect(await job(j.id)).toMatchObject({ priceStage: "office" });
    expect((await quote(bookingId)).draft).toMatchObject({ mustOrder: true });
    await step(bookingId, adminAuth(uid("office")), { kind: "offer", offer: { revision: 1, totalPaise: 900000, workingMinutes: 120, included: "Clutch plate and fitting", excluded: "", termsVersion: "garage-v1", lines } });
    expect(await job(j.id)).toMatchObject({ priceStage: "customer" });
    await step(bookingId, customerAuth(customerId), { kind: "answer", decision: "accept", offerRevision: 1 });
    expect((await quote(bookingId)).phase).toBe("accepted");
    expect(await job(j.id)).toMatchObject({ priceStage: "over" });
    // The work is a new booking from Quotes; this inspection visit does not move into a bay.
    await expect(standbyBooking.run({ data: { jobId: j.id, action: "admit", bayId: BAY }, auth: studioAuth(uid("staff")) } as never)).rejects.toThrow();
    await cancelWalkinJob.run({ data: { jobId: j.id, reason: "Inspection done. Car collected." }, auth: studioAuth(uid("staff")) } as never);
    expect((await job(j.id)).status).toBe("CANCELLED");
    expect((await booking(bookingId)).status).toBe("CANCELLED");
    expect((await quote(bookingId)).phase).toBe("accepted"); // the customer can still book the work
  });
});
