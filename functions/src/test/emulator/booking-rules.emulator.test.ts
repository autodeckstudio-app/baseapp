/** The owner's booking rules: only the admin saves them, every save is a new version, and a booking keeps the version it was made under. */
import { describe, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { BOOKING_RULES, type Booking } from "@autodeck/core";
import { createBooking } from "../helpers/paid-advance-booking.js";
import { saveBookingRules } from "../../functions/studio/saveBookingRules.js";
import { getStudioInfo } from "../../functions/studio/getStudioInfo.js";

const db = getFirestore(), TENANT = "rules-tenant";
let seq = 0;
const uid = (p: string) => `${p}-${Date.now()}-${++seq}`;
const as = (role: string, id: string, tenantId = TENANT, studioId: string | null = null) => ({ uid: id, token: { role, tenantId, studioId } });
const { version: _start, ...start } = BOOKING_RULES;
const day = new Date(Date.now() + 6 * 86_400_000).toISOString().slice(0, 10);

async function studio(extra: object = {}) {
  const id = uid("rules-studio");
  await db.collection("studioConfig").doc(id).set({ id, tenantId: TENANT, studioId: id, name: "Rules studio", timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 18, taxDescription: "GST 18%", operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "09:00", close: "19:00", closed: false })), holidays: [], vehiclePlateRegex: "^.*$", slotIntervalMinutes: 30, maxAdvanceBookingDays: 30, cancellationWindowHours: 24, bays: [1, 2, 3].map((n) => ({ id: `${id}-b${n}`, tenantId: TENANT, studioId: id, name: `b${n}`, bayType: "protection", active: true })), updatedAt: new Date().toISOString(), ...extra });
  return id;
}
const save = (studioId: string, expectedVersion: number, change: object, auth = as("admin", "rules-admin")) => saveBookingRules.run({ data: { studioId, expectedVersion, rules: { ...start, ...change } }, auth } as never);
const inForce = async (studioId: string) => ((await getStudioInfo.run({ data: { studioId }, auth: as("customer", "someone") } as never)) as { bookingRules: unknown }).bookingRules;

async function book(studioId: string, rulesVersion?: number) {
  const customerId = uid("rules-cust"), vehicleId = uid("rules-car"), serviceId = uid("rules-svc"), now = new Date().toISOString();
  await db.collection("customers").doc(customerId).set({ id: customerId, tenantId: TENANT, authUid: customerId, name: "Test", phone: "+919876543210", notificationPrefs: { push: false, quietMode: false }, createdAt: now, updatedAt: now });
  await db.collection("vehicles").doc(vehicleId).set({ id: vehicleId, tenantId: TENANT, ownerId: customerId, registrationNumber: `GJ01RU${String(seq).padStart(4, "0")}`, make: "Toyota", model: "Fortuner", year: 2023, color: "White", category: "suv", photoUrl: null, createdAt: now, updatedAt: now });
  await db.collection("memberships").doc(`prio-${customerId}`).set({ id: `prio-${customerId}`, tenantId: TENANT, customerId, status: "active", prioritySlot: true, endDate: null });
  await db.collection("services").doc(serviceId).set({ id: serviceId, tenantId: TENANT, name: "Film", category: "ppf", brand: "TestBrand", description: "Test", basePrice: 10_000_00, currency: "INR", estimatedDurationMinutes: 120, warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null, vehicleCategoryPricing: [], requiredBayType: "protection", membershipWashEligible: false, active: true, displayOrder: 0, createdAt: now, updatedAt: now });
  const r = (await createBooking.run({ data: { serviceId, vehicleId, vehicleCategory: "suv", studioId, scheduledDate: day, scheduledTime: "11:00", idempotencyKey: uid("idem"), ...(rulesVersion === undefined ? {} : { rulesVersion }) }, auth: as("customer", customerId) } as never)) as { booking: Booking };
  return (await db.collection("bookings").doc(r.booking.id).get()).data() as Booking;
}

describe("saving the rules", () => {
  it("starts from the agreed set, and each save is a new version with a record of who changed what", async () => {
    const id = await studio();
    expect(await inForce(id)).toEqual(BOOKING_RULES);
    expect(await save(id, 0, { waitDays: 45 })).toEqual({ bookingRules: { ...BOOKING_RULES, version: 1, waitDays: 45 } });
    expect(await inForce(id)).toMatchObject({ version: 1, waitDays: 45 });
    const log = (await db.collection("auditLog").where("entityId", "==", id).get()).docs.map((d) => d.data());
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ before: { bookingRules: { waitDays: 60 } }, after: { bookingRules: { waitDays: 45 } } });
  });
  it("saving the same numbers changes nothing", async () => {
    const id = await studio();
    expect(await save(id, 0, {})).toEqual({ bookingRules: BOOKING_RULES });
    expect((await db.collection("auditLog").where("entityId", "==", id).get()).empty).toBe(true);
  });
  it("refuses an old screen, a number out of range, staff, customers and another studio's admin", async () => {
    const id = await studio();
    await save(id, 0, { freeMoves: 2 });
    await expect(save(id, 0, { freeMoves: 3 })).rejects.toMatchObject({ code: "aborted" });
    await expect(save(id, 1, { bigLatePercent: 90 })).rejects.toMatchObject({ code: "invalid-argument" });
    await expect(save(id, 1, { surprise: 1 })).rejects.toMatchObject({ code: "invalid-argument" });
    for (const auth of [as("studio", "s", TENANT, id), as("customer", "c"), as("admin", "x", "other-tenant")]) await expect(save(id, 1, { freeMoves: 3 }, auth)).rejects.toMatchObject({ code: "permission-denied" });
    expect(await inForce(id)).toMatchObject({ version: 1, freeMoves: 2 });
  });
  it("uses the agreed set when the saved record is damaged, and moves past its version", async () => {
    const id = await studio({ bookingRules: { ...BOOKING_RULES, version: 4, bigLatePercent: 900 } });
    expect(await inForce(id)).toEqual(BOOKING_RULES);
    expect(await save(id, 0, { waitDays: 30 })).toMatchObject({ bookingRules: { version: 5, waitDays: 30, bigLatePercent: 10 } });
  });
});

describe("a booking keeps its rules", () => {
  it("stores what the customer read, also after the owner changes them", async () => {
    const id = await studio(), b = await book(id, 0);
    expect(b.bookingRules).toEqual(BOOKING_RULES);
    await save(id, 0, { bigLatePercent: 15 });
    expect(((await db.collection("bookings").doc(b.id).get()).data() as Booking).bookingRules).toEqual(BOOKING_RULES);
  });
  it("asks the customer to look again when the rules changed while they were booking", async () => {
    const id = await studio();
    await save(id, 0, { bigLatePercent: 15 });
    await expect(book(id, 0)).rejects.toMatchObject({ code: "aborted", details: { code: "booking_rules_changed" } });
  });
  it("leaves an older app on the earlier fees", async () => {
    expect((await book(await studio())).bookingRules).toBeUndefined();
  });
});
