/**
 * Hours in the bay, days at our place (owner, 24 Dec 2026). The bay is held only for the work; the car then dries
 * outside while the next car goes in, and the customer is told the day it goes home. Real handlers, real emulator.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { Booking, ServiceJob } from "@autodeck/core";

import { createBooking } from "../helpers/paid-advance-booking.js";
import { rescheduleBooking } from "../../functions/booking/rescheduleBooking.js";
import { getAvailability } from "../../functions/booking/getAvailability.js";
import { assignBay } from "../../functions/job/assignBay.js";
import { createWalkinJob } from "../../functions/job/createWalkinJob.js";
import { releaseCompletedBay } from "../../functions/job/releaseCompletedBay.js";
import { stageFixture as advanceJobStatus } from "./stage-fixture.js";

const db = getFirestore();
const TENANT = "dry-tenant";
let seq = 0, studio = "", film = "";
const uid = (p: string) => `${p}-${Date.now()}-${++seq}`;
const staff = () => ({ uid: "dry-staff", token: { role: "studio", tenantId: TENANT, studioId: studio } });
const customer = (id: string) => ({ uid: id, token: { role: "customer", tenantId: TENANT, studioId: null } });
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
function nextWeekday(dow: number): string {
  let day = shift(new Date().toISOString().slice(0, 10), 5);
  while (new Date(`${day}T12:00:00Z`).getUTCDay() !== dow) day = shift(day, 1);
  return day;
}
const jobOf = async (id: string) => (await db.collection("jobs").doc(id).get()).data() as ServiceJob;

async function seed(bays: number, allHours = false) {
  studio = uid("dry-studio"); film = uid("dry-film");
  await db.collection("studioConfig").doc(studio).set({
    id: studio, tenantId: TENANT, studioId: studio, name: "Dry", timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 18, taxDescription: "GST 18%",
    operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: allHours ? "00:00" : "09:00", close: allHours ? "23:59" : "19:00", closed: !allHours && dayOfWeek === 0 })),
    holidays: [], vehiclePlateRegex: "^[A-Z]{2}[0-9]{2}[A-Z]{1,2}[0-9]{4}$", slotIntervalMinutes: 30, maxAdvanceBookingDays: 30, cancellationWindowHours: 24,
    bays: Array.from({ length: bays }, (_, i) => ({ id: `${studio}-p${i + 1}`, tenantId: TENANT, studioId: studio, name: `Protection Bay ${i + 1}`, bayType: "protection", active: true })),
  });
  await db.collection("services").doc(film).set({
    id: film, tenantId: TENANT, name: "Film", category: "ppf", brand: "B", description: "Film", basePrice: 10000000, currency: "INR", estimatedDurationMinutes: 480,
    vehicleCategoryPricing: [], requiredBayType: "protection", membershipWashEligible: false, active: true, displayOrder: 0,
  });
}
async function owner() {
  const id = uid("dry-cust"), car = uid("dry-car");
  await db.collection("customers").doc(id).set({ id, tenantId: TENANT, authUid: id, name: "Dry", phone: "+919876543210", deletedAt: null });
  await db.collection("vehicles").doc(car).set({ id: car, tenantId: TENANT, ownerId: id, registrationNumber: "GJ01AB1234", make: "QA", model: "Car", category: "suv", deletedAt: null });
  await db.collection("memberships").doc(`prio-${id}`).set({ id: `prio-${id}`, tenantId: TENANT, customerId: id, status: "active", prioritySlot: true, endDate: null });
  return { id, car };
}
async function book(day: string, who: { id: string; car: string }) {
  const r = (await createBooking.run({ data: { serviceId: film, vehicleId: who.car, vehicleCategory: "suv", studioId: studio, scheduledDate: day, scheduledTime: "09:00", idempotencyKey: uid("idem") }, auth: customer(who.id) } as never)) as { booking: Booking };
  return r.booking;
}

describe("booking", () => {
  it("offers a full week of start times, not only the first days", async () => {
    await seed(3, true); const who = await owner();
    const { slots } = (await getAvailability.run({ data: { serviceId: film, studioId: studio, startDate: new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10), lookAheadDays: 7 }, auth: customer(who.id) } as never)) as { slots: { date: string; startAt: string }[] };
    expect(new Set(slots.map((s) => s.date)).size).toBeGreaterThanOrEqual(6);
    expect(slots.every((s) => Date.parse(s.startAt) > Date.now() - 6e4)).toBe(true);
  });
  it("holds the bay for the 8 hours only, and tells the customer the day the car goes home", async () => {
    await seed(1);
    const monday = nextWeekday(1);
    const { slots } = (await getAvailability.run({ data: { serviceId: film, studioId: studio, startDate: monday, lookAheadDays: 1 }, auth: customer((await owner()).id) } as never)) as { slots: { date: string; estimatedEndDate: string; stay?: unknown }[] };
    expect(slots.find((s) => s.date === monday)).toMatchObject({ estimatedEndDate: monday, stay: { days: 2, until: shift(monday, 2) } });

    const first = await book(monday, await owner());
    expect(first).toMatchObject({ estimatedEndDate: monday, estimatedEndTime: "17:00", stay: { days: 2, until: shift(monday, 2) } });
    const job = (await db.collection("jobs").where("bookingId", "==", first.id).get()).docs[0]!.data() as ServiceJob;
    expect(job.stay).toEqual(first.stay);
    // The first car is still with us on Tuesday, but not in the bay.
    expect((await book(shift(monday, 1), await owner())).bayId).toBe(first.bayId);
  });
  it("a new day moves the going-home day with it, and never onto a closed day", async () => {
    await seed(1);
    // A week further on, so the first day is never inside the 24 hours in which the app refuses a change.
    const friday = shift(nextWeekday(5), 7), who = await owner();
    const b = await book(shift(friday, -4), who);
    const moved = (await rescheduleBooking.run({ data: { bookingId: b.id, newDate: friday, newTime: "09:00", idempotencyKey: uid("idem") }, auth: customer(who.id) } as never)) as { booking: Booking };
    expect(moved.booking.stay).toEqual({ days: 2, until: shift(friday, 3) }); // Sunday is closed, so Monday
  });
});

describe("on the floor", () => {
  let id = "";
  const release = (more: object = {}) => releaseCompletedBay.run({ data: { jobId: id, confirmWorkCompleteAndBayEmpty: true, ...more }, auth: staff() } as never);
  const walkIn = async () => { const w = await owner(); return createWalkinJob.run({ data: { serviceId: film, studioId: studio, vehicleId: w.car, customerId: w.id, vehicleCategory: "suv", bayId: `${studio}-p1` }, auth: staff() } as never); };
  beforeEach(async () => {
    await seed(2, true);
    const w = await owner(), now = Date.now(), today = new Date(now + 5.5 * 36e5).toISOString().slice(0, 10);
    id = uid("dry-job");
    await db.collection("jobs").doc(id).set({
      id, tenantId: TENANT, studioId: studio, bookingId: null, customerId: w.id, vehicleId: w.car, serviceId: film, bayId: `${studio}-p1`, assignedEmployeeId: null, status: "IN_PROGRESS", statusHistory: [],
      scheduledDate: today, scheduledAt: new Date(now - 6 * 36e5).toISOString(), estimatedEndAt: new Date(now + 36e5).toISOString(), estimatedEndDate: today, estimatedDurationMinutes: 420,
      priceBreakdown: { total: 0 }, totalAmount: 0, paymentStatus: "unpaid", isWalkIn: true, createdAt: new Date(now).toISOString(), updatedAt: new Date(now).toISOString(),
    });
  });

  it("the bay takes the next car while the first one dries, and the job stays open", async () => {
    await expect(walkIn()).rejects.toThrow(/occupied/i);
    expect(await release({ outsideToDry: true })).toMatchObject({ released: true, outside: true });
    const out = await jobOf(id);
    expect(out.status).toBe("IN_PROGRESS");
    // A job from before stays were kept gets its day when it goes outside.
    expect(out.stay).toEqual({ days: 2, until: shift(out.scheduledDate, 2) });
    await walkIn();
    expect(await release({ outsideToDry: true })).toMatchObject({ alreadyReleased: true });
    // The final check happens outside: no bay is taken again.
    await advanceJobStatus.run({ data: { jobId: id }, auth: staff() });
    expect(await jobOf(id)).toMatchObject({ status: "QUALITY_CHECK", bayReleasedAt: out.bayReleasedAt });
  });
  it("a drying car comes back only into a free bay, and is never promised an earlier day", async () => {
    await release({ outsideToDry: true });
    const { stay } = await jobOf(id);
    await walkIn();
    const back = (n: number) => assignBay.run({ data: { jobId: id, bayId: `${studio}-p${n}`, reason: "Touch-up" }, auth: staff() } as never);
    await expect(back(1)).rejects.toThrow(/still has a car in it/);
    await back(2);
    const j = await jobOf(id);
    expect(j).toMatchObject({ bayId: `${studio}-p2`, status: "IN_PROGRESS", stay });
    expect(j.bayReleasedAt).toBeUndefined();
    expect(Date.parse(j.estimatedEndAt)).toBeGreaterThan(Date.now() + 50 * 60_000);
  });
  it("needs the work to have started, and a plain release still needs a finished car", async () => {
    await expect(release()).rejects.toThrow(/Only completed/);
    for (const status of ["VEHICLE_RECEIVED", "PENDING_VEHICLE"]) {
      await db.collection("jobs").doc(id).update({ status });
      await expect(release({ outsideToDry: true })).rejects.toThrow(/Start the work/);
    }
    expect((await jobOf(id)).bayReleasedAt).toBeUndefined();
  });
});
