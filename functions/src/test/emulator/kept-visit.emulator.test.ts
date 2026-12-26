/**
 * A booked car that did not come (owner, 25 Dec 2026), through the real handlers on the Firestore emulator:
 * anything paid and all bigger work stays booked and waits for a new time; an unpaid wash ends that day.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { Booking, Service, ServiceJob, StudioConfig } from "@autodeck/core";
import { createBooking } from "../helpers/paid-advance-booking.js";
import { getAvailability } from "../../functions/booking/getAvailability.js";
import { rescheduleBooking } from "../../functions/booking/rescheduleBooking.js";
import { cancelBooking } from "../../functions/booking/cancelBooking.js";
import { standbyBooking } from "../../functions/job/standbyBooking.js";
import { advanceJobStatus } from "../../functions/job/advanceJobStatus.js";
import { askNewTime } from "../../functions/booking/askNewTime.js";
import { earlyDrop } from "../../functions/booking/earlyDrop.js";
import { flagMissedBookings } from "../../lib/missed-bookings.js";

const db = getFirestore();
const TENANT = "kept-tenant", STUDIO = "kept-studio", DAY = 86_400_000;
let seq = 0;
const uid = (p: string) => `${p}-${Date.now()}-${++seq}`;
const customer = (id: string) => ({ uid: id, token: { role: "customer", tenantId: TENANT, studioId: null } });
const staff = { uid: "kept-staff", token: { role: "studio", tenantId: TENANT, studioId: STUDIO } };
const day = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const read = async <T>(col: string, id: string) => (await db.collection(col).doc(id).get()).data() as T;
const jobOf = async (bookingId: string) => (await db.collection("jobs").where("bookingId", "==", bookingId).get()).docs[0]!.data() as ServiceJob;
const reservations = async (bookingId: string) => (await db.collection("bayReservations").where("bookingId", "==", bookingId).get()).docs.map((d) => d.data()).filter((r) => r["status"] === "active");

beforeAll(async () => {
  await db.collection("studioConfig").doc(STUDIO).set({
    id: STUDIO, tenantId: TENANT, studioId: STUDIO, name: "Kept studio", timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 0, taxDescription: "",
    operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "00:00", close: "23:59", closed: false })),
    holidays: [], vehiclePlateRegex: ".*", slotIntervalMinutes: 30, maxAdvanceBookingDays: 30, cancellationWindowHours: 24,
    bays: [["wash", "wash"], ["ppf", "protection"]].map(([id, bayType]) => ({ id: `kept-${id}`, tenantId: TENANT, studioId: STUDIO, name: id, bayType, active: true })),
    updatedAt: new Date().toISOString(),
  } as unknown as StudioConfig);
});

async function service(category: "washing" | "ppf"): Promise<Service> {
  const now = new Date().toISOString();
  const s = { id: uid(`kept-${category}`), tenantId: TENANT, name: category, category, brand: null, description: "Test", basePrice: 100000, currency: "INR", estimatedDurationMinutes: 60, warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null, vehicleCategoryPricing: [], requiredBayType: category === "washing" ? "wash" : "protection", membershipWashEligible: false, active: true, displayOrder: 0, createdAt: now, updatedAt: now } as unknown as Service;
  await db.collection("services").doc(s.id).set(s);
  return s;
}
/** Booked for a free day, then the clock is turned so its day was yesterday. `paid` keeps the 20% paid at booking. */
async function missed(kinds: ("washing" | "ppf")[], paid: boolean) {
  const who = uid("kept-cust"), car = uid("kept-car"), now = new Date().toISOString();
  await db.collection("customers").doc(who).set({ id: who, tenantId: TENANT, authUid: who, name: "Kept", phone: "+910000000000", notificationPrefs: { push: false, quietMode: false }, createdAt: now, updatedAt: now, deletedAt: null });
  await db.collection("vehicles").doc(car).set({ id: car, tenantId: TENANT, ownerId: who, registrationNumber: `GJ01KP${String(seq).padStart(4, "0")}`, make: "Kia", model: "Seltos", year: 2023, color: "Black", category: "suv", photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null });
  const [main, ...extra] = await Promise.all(kinds.map(service));
  const { booking } = (await createBooking.run({ data: { serviceId: main!.id, ...(extra.length ? { extraServiceIds: extra.map((s) => s.id) } : {}), vehicleId: car, vehicleCategory: "suv", studioId: STUDIO, scheduledDate: day(20 + (seq % 8)), scheduledTime: "11:00", idempotencyKey: uid("idem") }, auth: customer(who) } as never)) as { booking: Booking };
  const old = { scheduledAt: new Date(Date.now() - 1.5 * DAY).toISOString(), scheduledDate: day(-2), estimatedEndAt: new Date(Date.now() - 1.4 * DAY).toISOString(), estimatedEndDate: day(-2) };
  const money = paid ? { paymentStatus: "partial", advancePaidAt: new Date().toISOString() } : { paymentStatus: "unpaid", advancePaidAt: null, advancePaymentId: null };
  await db.collection("bookings").doc(booking.id).update({ ...old, ...money });
  await db.collection("jobs").doc((await jobOf(booking.id)).id).update(old);
  if (!paid) for (const p of (await db.collection("payments").where("bookingId", "==", booking.id).get()).docs) await p.ref.delete();
  await flagMissedBookings(db);
  return { id: booking.id, who, serviceId: main!.id, extras: extra.map((s) => s.id) };
}
const move = (id: string, auth: unknown, n = 4) => rescheduleBooking.run({ data: { bookingId: id, newDate: day(n), newTime: "12:00", idempotencyKey: uid("move") }, auth } as never);
const booking = (id: string) => read<Booking>("bookings", id);

describe("a car that did not come", () => {
  it("an unpaid wash ends that day", async () => {
    const v = await missed(["washing"], false);
    expect(await booking(v.id)).toMatchObject({ status: "CANCELLED", cancelledBy: "system" });
    expect((await jobOf(v.id)).status).toBe("CANCELLED");
  });
  it("unpaid film stays booked without a bay; the customer picks any free day and it uses up no change", async () => {
    const v = await missed(["ppf"], false);
    expect(await booking(v.id)).toMatchObject({ status: "CONFIRMED", bayId: "", waitingSince: expect.any(String) });
    expect(await jobOf(v.id)).toMatchObject({ status: "PENDING_VEHICLE", bayId: "", waitingSince: expect.any(String) });
    const { slots } = (await getAvailability.run({ data: { serviceId: v.serviceId, studioId: STUDIO, startDate: day(4), lookAheadDays: 1, bookingId: v.id }, auth: customer(v.who) } as never)) as { slots: { startTime: string }[] };
    expect(slots.map((s) => s.startTime)).toContain("12:00");
    await expect(getAvailability.run({ data: { serviceId: v.serviceId, studioId: STUDIO, startDate: day(4), lookAheadDays: 1, bookingId: v.id }, auth: customer("someone-else") } as never)).rejects.toThrow();
    await move(v.id, customer(v.who));
    expect(await booking(v.id)).toMatchObject({ status: "CONFIRMED", scheduledDate: day(4), scheduledTime: "12:00", waitingSince: null, bayId: "kept-ppf", rescheduleCount: 0 });
    expect(await jobOf(v.id)).toMatchObject({ scheduledDate: day(4), waitingSince: null, bayId: "kept-ppf" });
  });
  it("unpaid and kept: the customer can still cancel, with no fee", async () => {
    const v = await missed(["ppf"], false);
    await cancelBooking.run({ data: { bookingId: v.id, reason: "Changed my mind" }, auth: customer(v.who) } as never);
    const b = await booking(v.id);
    expect(b.status).toBe("CANCELLED"); expect(b.cancellationFeePaise ?? 0).toBe(0);
  });
  it("a paid wash waits too: nothing is refunded by itself, and staff can give it a time", async () => {
    const v = await missed(["washing"], true);
    expect(await booking(v.id)).toMatchObject({ status: "CONFIRMED", waitingSince: expect.any(String) });
    expect((await db.collection("refundRequests").where("bookingId", "==", v.id).get()).empty).toBe(true);
    await move(v.id, staff, 5);
    expect(await booking(v.id)).toMatchObject({ scheduledDate: day(5), waitingSince: null, bayId: "kept-wash" });
  });
  it("paid and kept: the customer can end it too, at the same charge as a late cancel", async () => {
    const v = await missed(["ppf"], true);
    await db.collection("payments").doc(`adv-${v.id}`).set({ id: `adv-${v.id}`, tenantId: TENANT, studioId: STUDIO, customerId: v.who, targetType: "booking", bookingId: v.id, jobId: null, amount: 20000, currency: "INR", status: "completed", method: "razorpay_payment_link", razorpayPaymentId: "pay_fixture", refundAmount: null });
    await db.collection("bookings").doc(v.id).update({ advancePaymentId: `adv-${v.id}` });
    await cancelBooking.run({ data: { bookingId: v.id, reason: "Not needed any more" }, auth: customer(v.who) } as never);
    expect(await booking(v.id)).toMatchObject({ status: "CANCELLED", cancellationFeeStatus: "withheld", cancellationFeePaise: 10000 });
  });
  it("a visit in two kinds of bays gives both back, and gets both again with the new time", async () => {
    const v = await missed(["washing", "ppf"], true);
    expect(await reservations(v.id)).toEqual([]);
    await move(v.id, customer(v.who), 6);
    const held = await reservations(v.id);
    expect(held.map((r) => r["bayId"]).sort()).toEqual(["kept-ppf", "kept-wash"]);
    expect(held.every((r) => String(r["startAt"]).startsWith(day(6)))).toBe(true);
    expect((await booking(v.id)).bayReservationIds).toHaveLength(2);
  });
  it("the car simply comes: it goes on the waiting list and then into a bay, never straight past the bay check", async () => {
    const v = await missed(["ppf"], true), job = await jobOf(v.id);
    await expect(advanceJobStatus.run({ data: { jobId: job.id }, auth: staff } as never)).rejects.toThrow();
    await standbyBooking.run({ data: { jobId: job.id, action: "enqueue" }, auth: staff } as never);
    expect(await booking(v.id)).toMatchObject({ status: "ACTIVE", waitingSince: null });
    await standbyBooking.run({ data: { jobId: job.id, action: "admit", bayId: "kept-ppf" }, auth: staff } as never);
    expect(await jobOf(v.id)).toMatchObject({ status: "VEHICLE_RECEIVED", bayId: "kept-ppf", waitingSince: null });
  });
  it("we cannot take the car: the customer is asked for a new time, and letting it go gives everything back", async () => {
    const admin = { uid: "kept-admin", token: { role: "admin", tenantId: TENANT, studioId: null } };
    const ask = (ids: string[], auth: unknown = admin) => askNewTime.run({ data: { studioId: STUDIO, bookingIds: ids }, auth } as never) as Promise<{ asked: string[]; left: { bookingId: string }[] }>;
    const a = await missed(["ppf"], true), b = await missed(["washing"], true);
    // Both get a time again; the first is only two hours away, so its own cancel would cost.
    for (const v of [a, b]) await move(v.id, staff, 7 + (v === b ? 1 : 0));
    const soon = new Date(Date.now() + 2 * 3_600_000).toISOString();
    await db.collection("bookings").doc(a.id).update({ scheduledAt: soon });
    await db.collection("payments").doc(`adv-${a.id}`).set({ id: `adv-${a.id}`, tenantId: TENANT, studioId: STUDIO, customerId: a.who, targetType: "booking", bookingId: a.id, jobId: null, amount: 20000, currency: "INR", status: "completed", method: "razorpay_payment_link", razorpayPaymentId: "pay_ask", refundedAmount: 0, createdAt: soon, updatedAt: soon });
    await db.collection("bookings").doc(a.id).update({ advancePaymentId: `adv-${a.id}` });
    const misses = (await booking(a.id)).missCount;
    await expect(ask([a.id], staff)).rejects.toThrow();
    const said = await ask([a.id, b.id, "nobody"]);
    expect(said.asked).toEqual([a.id, b.id]); expect(said.left.map((l) => l.bookingId)).toEqual(["nobody"]);
    expect(await booking(a.id)).toMatchObject({ status: "CONFIRMED", bayId: "", movedByUs: true, waitingSince: expect.any(String), paymentStatus: "partial", missCount: misses });
    expect(await jobOf(b.id)).toMatchObject({ status: "PENDING_VEHICLE", bayId: "" });
    await cancelBooking.run({ data: { bookingId: a.id, reason: "No other day works" }, auth: customer(a.who) } as never);
    const gone = await booking(a.id);
    expect(gone.status).toBe("CANCELLED"); expect(gone.cancellationFeePaise ?? 0).toBe(0);
    await move(b.id, customer(b.who), 9);
    expect(await booking(b.id)).toMatchObject({ waitingSince: null, movedByUs: false, bayId: "kept-wash" });
  });
  it("the car comes the evening before: it waits outside, keeps its time and bay, and the customer can no longer change it alone", async () => {
    const step = (id: string, what: string, auth: unknown) => earlyDrop.run({ data: { bookingId: id, step: what, ...(auth === staff ? {} : { customerContext: true }) }, auth } as never);
    const film = await missed(["ppf"], true), wash = await missed(["washing"], true);
    for (const v of [film, wash]) await move(v.id, staff, v === film ? 12 : 13);
    const before = await booking(film.id);
    await expect(step(wash.id, "plan", customer(wash.who))).rejects.toThrow(/cannot come in early/);
    await expect(step(film.id, "plan", customer(wash.who))).rejects.toThrow(/someone else/);
    expect(await step(film.id, "plan", customer(film.who))).toMatchObject({ dropOffDay: day(11), droppedOffAt: null });
    expect(await jobOf(film.id)).toMatchObject({ dropOffDay: day(11), status: "PENDING_VEHICLE" });
    // A new day takes the evening before along.
    await move(film.id, staff, 14);
    expect(await booking(film.id)).toMatchObject({ dropOffDay: day(13) });
    await step(film.id, "undo", customer(film.who));
    expect(await booking(film.id)).toMatchObject({ dropOffDay: null });
    await expect(step(film.id, "here", customer(film.who))).rejects.toThrow(/studio takes the car in/);
    await step(film.id, "here", staff);
    const now = await booking(film.id), job = await jobOf(film.id);
    expect(now).toMatchObject({ status: "CONFIRMED", scheduledDate: day(14), bayId: before.bayId, totalAmount: before.totalAmount, droppedOffAt: expect.any(String) });
    expect(job).toMatchObject({ status: "PENDING_VEHICLE", bayId: before.bayId, droppedOffAt: now.droppedOffAt });
    await expect(cancelBooking.run({ data: { bookingId: film.id, reason: "x" }, auth: customer(film.who) } as never)).rejects.toThrow(/car is with us/);
    await expect(move(film.id, customer(film.who), 15)).rejects.toThrow(/car is with us/);
    // Its day passes and it was never started: the car is here, so nothing is missed or asked for again.
    await db.collection("bookings").doc(film.id).update({ scheduledAt: new Date(Date.now() - 1.5 * DAY).toISOString(), scheduledDate: day(-2) });
    await flagMissedBookings(db);
    expect(await booking(film.id)).toMatchObject({ status: "CONFIRMED", waitingSince: null });
  });
});
