/**
 * The job card on the server: ticks by service, the work record written when the car is marked ready, a car that goes
 * from the garage to a studio bay on one visit, and the warranty for what was really fitted.
 */
import { it, expect } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { StudioConfig, Service, Vehicle, Booking, ServiceJob } from "@autodeck/core";
import { createBooking } from "../helpers/paid-advance-booking.js";
import { giveFreeCheck } from "../../functions/booking/giveFreeCheck.js";
import { rescheduleBooking } from "../../functions/booking/rescheduleBooking.js";
import { assignBay } from "../../functions/job/assignBay.js";
import { setWarrantyTerm } from "../../functions/warranty/setWarrantyTerm.js";
import { saveJobWork } from "../../functions/job/saveJobWork.js";
import { advanceJobStatus } from "./stage-fixture.js";
import { studioDate } from "../../lib/staff-days.js";

const db = getFirestore();
const TENANT = "card-tenant";
let seq = 0;
const uid = (p: string) => `${p}-${Date.now()}-${++seq}`;
const customerAuth = (u: string) => ({ uid: u, token: { role: "customer", tenantId: TENANT, studioId: null } });
const studioAuth = (u: string, studioId: string) => ({ uid: u, token: { role: "studio", tenantId: TENANT, studioId } });
const futureDate = () => new Date(Date.now() + 6 * 86_400_000).toISOString().slice(0, 10);

async function seedStudio(bays: Array<{ id: string; bayType: "wash" | "protection" | "general" }>) {
  const studioId = uid("card-studio");
  await db.collection("studioConfig").doc(studioId).set({
    id: studioId, tenantId: TENANT, studioId, name: "Mixed studio", timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 18, taxDescription: "GST 18%",
    operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "09:00", close: "19:00", closed: false })),
    holidays: [], vehiclePlateRegex: "^[A-Z]{2}[0-9]{2}[A-Z]{1,2}[0-9]{4}$", slotIntervalMinutes: 30, maxAdvanceBookingDays: 30, cancellationWindowHours: 24,
    bays: bays.map((b) => ({ id: `${studioId}-${b.id}`, tenantId: TENANT, studioId, name: b.id, bayType: b.bayType, active: true })),
    updatedAt: new Date().toISOString(),
  } as unknown as StudioConfig);
  return { studioId, bay: (id: string) => `${studioId}-${id}` };
}
async function seedService(requiredBayType: "wash" | "protection" | "general", minutes: number, name: string, extra: Partial<Service> = {}) {
  const now = new Date().toISOString();
  const s: Service = { id: uid("card-svc"), tenantId: TENANT, name, category: "washing", brand: null, description: "Test", basePrice: 1_000_00, currency: "INR", estimatedDurationMinutes: minutes, warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null, vehicleCategoryPricing: [], requiredBayType, membershipWashEligible: false, active: true, displayOrder: 0, createdAt: now, updatedAt: now, ...extra };
  await db.collection("services").doc(s.id).set(s);
  return s;
}
async function seedCustomer() {
  const customerId = uid("card-cust"), now = new Date().toISOString();
  await db.collection("customers").doc(customerId).set({ id: customerId, tenantId: TENANT, authUid: customerId, name: "Mixed", phone: "+919876543210", notificationPrefs: { push: false, quietMode: false }, createdAt: now, updatedAt: now, deletedAt: null });
  const vehicle: Vehicle = { id: uid("card-veh"), tenantId: TENANT, ownerId: customerId, registrationNumber: "GJ01MX" + String(seq).padStart(4, "0"), make: "Toyota", model: "Fortuner", year: 2023, color: "Black", category: "suv", photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null };
  await db.collection("vehicles").doc(vehicle.id).set(vehicle);
  await db.collection("memberships").doc(`prio-${customerId}`).set({ id: `prio-${customerId}`, tenantId: TENANT, customerId, status: "active", prioritySlot: true, endDate: null });
  return { customerId, vehicle };
}
async function bookCart(services: Service[], studioId: string, date: string, time = "11:00", who?: { customerId: string; vehicle: Vehicle }) {
  const c = who ?? (await seedCustomer());
  const [main, ...extras] = services;
  const res = (await createBooking.run({ data: { serviceId: main!.id, extraServiceIds: extras.map((s) => s.id), vehicleId: c.vehicle.id, vehicleCategory: "suv", studioId, scheduledDate: date, scheduledTime: time, idempotencyKey: uid("idem") }, auth: customerAuth(c.customerId) } as never)) as { booking: Booking };
  return { ...res, customerId: c.customerId };
}
const reservationsOf = async (bookingId: string) => (await db.collection("bayReservations").where("bookingId", "==", bookingId).get()).docs.map((d) => d.data()).sort((a, b) => String(a["startAt"]).localeCompare(String(b["startAt"])));

const jobOf = async (bookingId: string) => (await db.collection("jobs").where("bookingId", "==", bookingId).get()).docs[0]!.ref;
const data = async (ref: FirebaseFirestore.DocumentReference) => (await ref.get()).data() as ServiceJob;
const save = (auth: unknown, input: object) => saveJobWork.run({ data: input, auth } as never) as Promise<{ workSteps: Record<string, unknown>; finalChecks: Record<string, unknown> }>;
const next = (auth: unknown, jobId: string, extra: object = {}) => advanceJobStatus.run({ data: { jobId, ...extra }, auth });

it("one car, repair then film: garage ticks, moves bay, film fills itself, ready writes the record and the warranty", async () => {
  const s = await seedStudio([{ id: "gar-1", bayType: "general" }, { id: "ppf-1", bayType: "protection" }]);
  const repair = await seedService("general", 60, "Brake Pads, Shoes, Discs & Drums", { category: "garage" });
  const film = await seedService("protection", 120, "NAR M190", { category: "ppf", warrantyLabel: "5 years", warrantyDurationValue: 5, warrantyDurationUnit: "years" });
  const { booking, customerId } = await bookCart([repair, film], s.studioId, futureDate());
  const ref = await jobOf(booking.id), auth = studioAuth(uid("staff"), s.studioId);
  expect((await data(ref)).bayPlan!.map((b) => [b.serviceId, b.bayId])).toEqual([[repair.id, s.bay("gar-1")], [film.id, s.bay("ppf-1")]]);
  const garage = (await data(ref)).lines!.findIndex((l) => l.serviceId === repair.id), paint = 1 - garage;
  await expect(save(auth, { jobId: ref.id, tick: [`booked-${garage}:main`] })).rejects.toThrow("Start the work");
  await ref.update({ status: "IN_PROGRESS" });

  const first = await save(auth, { jobId: ref.id, tick: ["main", "pads", "fluid"].map((k) => `booked-${garage}:${k}`) });
  expect(Object.keys(first.finalChecks).sort()).toEqual(["brk_fluid", "brk_readings"]);
  await expect(save(auth, { jobId: ref.id, tick: [`booked-${garage}:bonnet`] })).rejects.toThrow("not on this car");

  // The next bay is a film bay, although the main service is a repair. The garage bay is free again at once.
  await assignBay.run({ data: { jobId: ref.id, bayId: s.bay("ppf-1") }, auth } as never);
  expect((await data(ref)).bayId).toBe(s.bay("ppf-1"));
  const kept = (await db.collection("bayReservations").where("bookingId", "==", booking.id).get()).docs.map((d) => [d.data()["bayId"], d.data()["status"]]);
  expect(kept).toContainEqual([s.bay("gar-1"), "released"]);
  expect(kept).toContainEqual([s.bay("ppf-1"), "active"]);

  await ref.update({ status: "QUALITY_CHECK", paymentStatus: "paid" });
  await save(auth, { jobId: ref.id, tick: ["prep", "bonnet", "bumper", "fenders", "left", "right", "roof", "rear"].map((k) => `booked-${paint}:${k}`) });
  await next(auth, ref.id);
  expect((await data(ref)).status).toBe("READY_FOR_DELIVERY");
  const record = (await db.collection("jobPerformedWork").doc(ref.id).get()).data()!;
  expect(record["ledger"]).toMatchObject({ revision: 1 });
  expect(record["ledger"].sealedAt).toBeTruthy();
  expect(record["ledger"].facts.map((f: { action: string }) => f.action).sort()).toEqual(["install", "service"]);
  expect(record["ledger"].facts.every((f: { qcBy: string }) => f.qcBy === auth.uid)).toBe(true);

  await db.collection("invoices").doc(uid("inv")).set({ id: "i", tenantId: TENANT, jobId: ref.id, customerId, status: "issued", total: 1 });
  // The product on the card is put right after the car is ready: the record gets a new version, the history keeps both.
  await save(auth, { jobId: ref.id, fitted: { lineId: `booked-${paint}`, name: "NAR M190", area: "full_body", replaces: null, roll: "M-77" } });
  expect((await db.collection("jobPerformedWork").doc(ref.id).collection("revisions").get()).size).toBe(2);
  await expect(save(auth, { jobId: ref.id, untick: [`booked-${paint}:prep`] })).rejects.toThrow("Start the work");
  await next(auth, ref.id);
  const j = await data(ref);
  expect(j.status).toBe("DELIVERED");
  // The car went home early: no bay stays kept for a later part of its visit.
  expect((await db.collection("bayReservations").where("bookingId", "==", j.bookingId).get()).docs.map((d) => d.data()["status"])).toEqual(["released", "released"]);
  expect((await db.collection(`vehicles/${j.vehicleId}/protections`).get()).docs.map((d) => [d.data()["kind"], d.data()["coverage"]])).toEqual([["ppf", "full_body"]]);
  const w = (await db.collection("warranties").where("jobId", "==", ref.id).get()).docs.map((d) => d.data());
  expect(w).toHaveLength(1);
  expect(w[0]).toMatchObject({ id: ref.id, serviceId: film.id, warrantyLabel: "5 years", kind: "ppf", area: "full_body", productBatchNumber: "M-77", endDate: studioDate(new Date(j.sealedAt!)).replace(/^\d{4}/, (y) => String(Number(y) + 5)) });
});

it("film and ceramic on one visit give two warranties; a different film never takes the booked one's years", async () => {
  const s = await seedStudio([{ id: "ppf-1", bayType: "protection" }]);
  const years = { warrantyLabel: "3 years", warrantyDurationValue: 3, warrantyDurationUnit: "years" as const };
  const film = await seedService("protection", 60, "NAR E190", { category: "ppf", ...years }), coat = await seedService("protection", 60, "Kovalent Graphene", { category: "ceramic", ...years });
  const run = async (filmName: string) => {
    const { booking, customerId } = await bookCart([film, coat], s.studioId, futureDate(), filmName === "NAR E190" ? "11:00" : "15:00");
    const ref = await jobOf(booking.id), auth = studioAuth(uid("staff"), s.studioId);
    await ref.update({ status: "IN_PROGRESS" });
    const lines = (await data(ref)).lines!, f = lines.findIndex((l) => l.serviceId === film.id), c = 1 - f;
    await save(auth, { jobId: ref.id, tick: [...["prep", "bonnet", "bumper", "fenders", "left", "right", "roof", "rear"].map((k) => `booked-${f}:${k}`), ...["prep", "polish", "wipe", "coat"].map((k) => `booked-${c}:${k}`)] });
    await save(auth, { jobId: ref.id, fitted: { lineId: `booked-${f}`, name: filmName, area: "full_body", replaces: null, roll: "R-204" } });
    await save(auth, { jobId: ref.id, fitted: { lineId: `booked-${c}`, name: "Kovalent Graphene", area: "full_body", replaces: null } });
    await ref.update({ status: "QUALITY_CHECK", paymentStatus: "paid" });
    await next(auth, ref.id);
    await db.collection("invoices").doc(uid("inv")).set({ id: "i", tenantId: TENANT, jobId: ref.id, customerId, status: "issued", total: 1 });
    await next(auth, ref.id, { recordedWorkRevision: 1 });
    return (await db.collection("warranties").where("jobId", "==", ref.id).get()).docs.map((d) => `${d.data()["serviceName"]} ${d.data()["productBatchNumber"]} ${d.data()["warrantyLabel"]}`).sort();
  };
  expect(await run("NAR E190")).toEqual(["Kovalent Graphene null 3 years", "NAR E190 R-204 3 years"]);
  expect(await run("Another film")).toEqual(["Another film R-204 Paint protection film", "Kovalent Graphene null 3 years"]);
});

it("ceramic on its own, no years saved: ready fills the record, handover makes the card, Office adds the years once", async () => {
  const s = await seedStudio([{ id: "ppf-1", bayType: "protection" }]);
  const coat = await seedService("protection", 60, "Koch Chemie Ceramic Body Cb0.01", { category: "ceramic" });
  const auth = studioAuth(uid("staff"), s.studioId), admin = { uid: uid("admin"), token: { role: "admin", tenantId: TENANT, studioId: null } };
  const years = (jobId: string, input: object, by: object = admin) => setWarrantyTerm.run({ data: { jobId, lineId: "booked-0", ...input }, auth: by } as never) as Promise<{ warrantyId: string | null; remembered: boolean }>;
  const visit = async (time: string, oldReady = false, who?: { customerId: string; vehicle: Vehicle }) => {
    const { booking, customerId } = await bookCart([coat], s.studioId, futureDate(), time, who), ref = await jobOf(booking.id);
    // A car made ready before this release has no record at all: handover makes it.
    await ref.update({ status: oldReady ? "READY_FOR_DELIVERY" : "QUALITY_CHECK", paymentStatus: "paid" });
    if (!oldReady) await next(auth, ref.id);
    await db.collection("invoices").doc(uid("inv")).set({ id: "i", tenantId: TENANT, jobId: ref.id, customerId, status: "issued", total: 1 });
    return ref;
  };
  const who = await seedCustomer(), first = await visit("11:00", false, who);
  expect((await data(first)).fitted).toMatchObject({ "booked-0": { name: coat.name, kind: "ceramic", area: "full_body", replaces: null } });
  await next(auth, first.id);
  const card = async (id: string) => (await db.collection("warranties").doc(id).get()).data()!;
  expect(await card(first.id)).toMatchObject({ serviceName: coat.name, kind: "ceramic", term: null, endDate: null, warrantyLabel: "Ceramic coating" });
  await expect(years(first.id, { value: 3, unit: "years" }, auth)).rejects.toMatchObject({ code: "permission-denied" });
  expect(await years(first.id, { value: 3, unit: "years" })).toEqual({ warrantyId: first.id, remembered: true });
  expect(await card(first.id)).toMatchObject({ warrantyLabel: "3-year warranty", term: { value: 3, unit: "years", by: "studio" }, endDate: expect.any(String) });
  // A slip is put right the same day; later the years only get longer. The product's own page is not touched.
  await years(first.id, { value: 2, unit: "years" });
  await db.collection("warranties").doc(first.id).update({ termAt: "2026-01-01T00:00:00.000Z" });
  await expect(years(first.id, { value: 1, unit: "years" })).rejects.toThrow("longer, not shorter");
  await years(first.id, { value: 3, unit: "years" });
  expect((await card(first.id))["warrantyLabel"]).toBe("3-year warranty");
  expect((await db.collection("services").doc(coat.id).get()).data()!["updatedAt"]).toBe(coat.updatedAt);

  // The next car needs nobody: the years are known, and the new coat takes the place of the old one on the car's record.
  const second = await visit("15:00", true, who);
  await next(auth, second.id);
  expect(await card(second.id)).toMatchObject({ warrantyLabel: "3-year warranty" });
  const records = (await db.collection(`vehicles/${who.vehicle.id}/protections`).get()).docs.map((d) => d.data());
  expect(records.map((r) => [r["lifecycle"], r["provider"], r["warrantyYears"]]).sort()).toEqual([["current", coat.name, 3], ["superseded", coat.name, null]]);
});

it("a free check: the customer picks the time, nothing is billed, no new warranty, and one is open at a time", async () => {
  const s = await seedStudio([{ id: "ppf-1", bayType: "protection" }]);
  const film = await seedService("protection", 60, "NAR E190", { category: "ppf", warrantyLabel: "3 years", warrantyDurationValue: 3, warrantyDurationUnit: "years" as const });
  const { booking, customerId } = await bookCart([film], s.studioId, futureDate());
  const first = await jobOf(booking.id), admin = { uid: uid("admin"), token: { role: "admin", tenantId: TENANT, studioId: null } }, auth = studioAuth(uid("staff"), s.studioId);
  const give = (by: object = admin) => giveFreeCheck.run({ data: { jobId: first.id, serviceId: film.id, minutes: 60 }, auth: by } as never) as Promise<{ bookingId: string }>;
  await expect(give()).rejects.toThrow("has not gone home yet");
  await first.update({ status: "DELIVERED", paymentStatus: "paid" });
  await expect(give(auth)).rejects.toMatchObject({ code: "permission-denied" });
  const { bookingId } = await give();
  expect((await give()).bookingId).toBe(bookingId);
  const ref = db.collection("bookings").doc(bookingId), job = await jobOf(bookingId);
  expect((await ref.get()).data()).toMatchObject({ customerId, checkOf: first.id, totalAmount: 0, status: "CONFIRMED", waitingSince: expect.any(String) });
  await rescheduleBooking.run({ data: { bookingId, newDate: futureDate(), newTime: "15:00", idempotencyKey: uid("mv") }, auth: admin } as never);
  expect((await data(job)).waitingSince).toBeNull();
  await job.update({ status: "IN_PROGRESS" });
  await save(auth, { jobId: job.id, tick: ["booked-0:look", "booked-0:fix"] });
  await job.update({ status: "QUALITY_CHECK" });
  await next(auth, job.id);
  await next(auth, job.id, { protectionWork: [] });
  expect((await data(job)).status).toBe("DELIVERED");
  for (const col of ["warranties", "invoices", "payments"]) expect((await db.collection(col).where("jobId", "==", job.id).get()).size).toBe(0);
  expect((await give()).bookingId).not.toBe(bookingId);
});

it("the approved quote is the garage's list, and a part can be on its way", async () => {
  const s = await seedStudio([{ id: "gar-1", bayType: "general" }]);
  const repair = await seedService("general", 60, "First-look Assessment", { category: "garage" });
  const { booking } = await bookCart([repair], s.studioId, futureDate());
  const ref = await jobOf(booking.id), auth = studioAuth(uid("staff"), s.studioId);
  await ref.update({ status: "IN_PROGRESS", workLines: [{ kind: "part", label: "Left lower arm", amountPaise: 300000 }, { kind: "labour", label: "Fitting", amountPaise: 50000 }] });
  expect((await save(auth, { jobId: ref.id, waiting: { step: "booked-0:q0", note: "Comes at 3 pm" } })).workSteps["booked-0:q0"]).toMatchObject({ waiting: "Comes at 3 pm" });
  await expect(save(auth, { jobId: ref.id, waiting: { step: "booked-0:q1", note: "x" } })).rejects.toThrow("Only a part");
  const done = await save(auth, { jobId: ref.id, tick: ["booked-0:q0", "booked-0:q1"] });
  expect(done.workSteps["booked-0:q0"]).not.toHaveProperty("waiting");
  expect(Object.keys((await save(auth, { jobId: ref.id, untick: ["booked-0:q0"] })).workSteps)).toEqual(["booked-0:q1"]);
  await expect(save(studioAuth("other", "another-studio"), { jobId: ref.id, tick: ["booked-0:q0"] })).rejects.toThrow("different studio");
});
