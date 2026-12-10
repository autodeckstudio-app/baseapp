/**
 * ZZ-QA fixtures shared by the QA automation suites (functions/src/test/qa).
 *
 * Every record is clearly fake: ids and names start with ZZ-QA, phone numbers
 * are in the reserved +91 98000 range, and the suites only ever run against the
 * Firebase emulators (emulator-setup.ts points the Admin SDK there; the qa
 * runner forces a demo-* project id, which can never reach a live backend).
 *
 * Roles: one admin, one staff (studio role), two customers (A and B), cars for
 * each, and a garage service priced by quote, plus a fixed-price wash.
 */
import { getFirestore } from "firebase-admin/firestore";
import type { Booking, ServiceJob, StudioConfig } from "@autodeck/core";

export const QA = "ZZ-QA";
export const db = () => getFirestore();

let seq = 0;
export const qaId = (p: string) => `${QA}-${p}-${Date.now().toString(36)}-${++seq}`;

export type Ctx = {
  tenantId: string;
  studioId: string;
  otherStudioId: string;
  adminUid: string;
  staffUid: string;
  otherStaffUid: string;
  customerA: { id: string; vehicleId: string };
  customerB: { id: string; vehicleId: string };
  quoteServiceId: string;
  washServiceId: string;
};

export const auth = {
  admin: (c: Ctx) => ({ uid: c.adminUid, token: { role: "admin", tenantId: c.tenantId, studioId: null, name: "ZZ-QA Admin" } }),
  staff: (c: Ctx) => ({ uid: c.staffUid, token: { role: "studio", tenantId: c.tenantId, studioId: c.studioId, name: "ZZ-QA Staff" } }),
  otherStaff: (c: Ctx) => ({ uid: c.otherStaffUid, token: { role: "studio", tenantId: c.tenantId, studioId: c.otherStudioId, name: "ZZ-QA Other Staff" } }),
  customer: (c: Ctx, who: "A" | "B" = "A") => {
    const id = who === "A" ? c.customerA.id : c.customerB.id;
    return { uid: id, token: { role: "customer", tenantId: c.tenantId, studioId: null } };
  },
};

/** Call a v2 onCall handler in-process, the way the existing emulator suites do. */
export async function call<T = unknown>(fn: { run: (r: never) => unknown }, a: unknown, data: unknown): Promise<T> {
  return (await fn.run({ data, auth: a, rawRequest: { headers: {}, ip: "127.0.0.1" } } as never)) as T;
}

const allDays = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, open: "00:00", close: "23:59", closed: false }));

async function studio(tenantId: string, studioId: string, now: string) {
  const config = {
    id: studioId, tenantId, studioId, name: `${QA} Studio`, timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 18, taxDescription: "GST 18%",
    operatingHours: allDays, holidays: [], vehiclePlateRegex: ".*", slotIntervalMinutes: 30, maxAdvanceBookingDays: 30, cancellationWindowHours: 24,
    bays: Array.from({ length: 24 }, (_, i) => ({ id: `${studioId}-bay-${i + 1}`, tenantId, studioId, name: `${QA} Bay ${i + 1}`, bayType: i < 12 ? "general" : "wash", active: true })),
    updatedAt: now,
  } as unknown as StudioConfig;
  await db().collection("studioConfig").doc(studioId).set(config);
}

/** One more car for a customer. A new plate per call, so suites never collide on a car. */
export async function newVehicle(tenantId: string, ownerId: string, label = "X", now = new Date().toISOString()) {
  const id = qaId(`car-${label}`);
  await db().collection("vehicles").doc(id).set({ id, tenantId, ownerId, registrationNumber: `ZZ01QA${String(++seq).padStart(4, "0")}`, make: "Hyundai", model: "Creta", year: 2023, color: "White", category: "suv", photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null });
  return id;
}

async function customer(tenantId: string, label: string, phone: string, now: string) {
  const id = qaId(`cust-${label}`);
  await db().collection("customers").doc(id).set({ id, tenantId, authUid: id, name: `${QA} Customer ${label}`, phone, email: null, notificationPrefs: { push: false, quietMode: false }, createdAt: now, updatedAt: now, deletedAt: null });
  const vehicleId = await newVehicle(tenantId, id, label, now);
  return { id, vehicleId };
}

async function employee(tenantId: string, studioId: string | null, role: "admin" | "studio", now: string) {
  const uid = qaId(role);
  await db().collection("employees").doc(uid).set({ id: uid, tenantId, studioId, authUid: uid, name: `${QA} ${role === "admin" ? "Admin" : "Staff"}`, email: `${uid.toLowerCase()}@qa.invalid`, phone: null, role, active: true, createdAt: now, updatedAt: now });
  return uid;
}

/** Fresh, isolated ZZ-QA world. A new studio id per call means fresh bays every run. */
export async function seedQaWorld(tenantId = `${QA}-tenant`): Promise<Ctx> {
  const now = new Date().toISOString();
  const studioId = qaId("studio");
  const otherStudioId = qaId("studio-other");
  await studio(tenantId, studioId, now);
  await studio(tenantId, otherStudioId, now);

  const quoteServiceId = qaId("svc-garage-brakes");
  await db().collection("services").doc(quoteServiceId).set({
    id: quoteServiceId, tenantId, name: `${QA} Brake inspection and repair`, category: "garage", brand: null, description: "Inspect first, then a quote.",
    basePrice: 0, priceOnRequest: true, currency: "INR", estimatedDurationMinutes: 60, warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null,
    vehicleCategoryPricing: [], requiredBayType: "general", membershipWashEligible: false, active: true, displayOrder: 0, createdAt: now, updatedAt: now,
  });
  const washServiceId = qaId("svc-wash");
  await db().collection("services").doc(washServiceId).set({
    id: washServiceId, tenantId, name: `${QA} Exterior wash`, category: "washing", brand: null, description: "Fixed-price wash.",
    basePrice: 50000, priceOnRequest: false, currency: "INR", estimatedDurationMinutes: 45, warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null,
    vehicleCategoryPricing: [
      { vehicleCategory: "hatchback", additionalPricePaise: 0 },
      { vehicleCategory: "sedan", additionalPricePaise: 10000 },
      { vehicleCategory: "suv", additionalPricePaise: 20000 },
      { vehicleCategory: "van", additionalPricePaise: 30000 },
    ],
    requiredBayType: "wash", membershipWashEligible: false, active: true, displayOrder: 1, createdAt: now, updatedAt: now,
  });

  return {
    tenantId, studioId, otherStudioId,
    adminUid: await employee(tenantId, null, "admin", now),
    staffUid: await employee(tenantId, studioId, "studio", now),
    otherStaffUid: await employee(tenantId, otherStudioId, "studio", now),
    customerA: await customer(tenantId, "A", "+919800000101", now),
    customerB: await customer(tenantId, "B", "+919800000102", now),
    quoteServiceId, washServiceId,
  };
}

let bayN = 0;
/** A quote-on-request walk-in started by staff (or admin). Price starts unset (0). */
export async function quoteWalkIn(c: Ctx, by: "staff" | "admin" = "staff", who: "A" | "B" = "A") {
  const { createWalkinJob } = await import("../../functions/job/createWalkinJob.js");
  const cust = who === "A" ? c.customerA : c.customerB;
  // A fresh car for every quote: createWalkinJob refuses a second open quote for the
  // same car and service (duplicate quote guard), and each suite wants its own job.
  const vehicleId = await newVehicle(c.tenantId, cust.id, who);
  const res = await call<{ job: ServiceJob }>(createWalkinJob, by === "staff" ? auth.staff(c) : auth.admin(c), {
    serviceId: c.quoteServiceId, vehicleId, vehicleCategory: "suv", bayId: `${c.studioId}-bay-${(++bayN % 12) + 1}`, customerId: cust.id, studioId: c.studioId,
  });
  return { job: res.job, bookingId: res.job.bookingId! };
}

export const job = async (id: string) => (await db().collection("jobs").doc(id).get()).data() as ServiceJob;
export const booking = async (id: string) => (await db().collection("bookings").doc(id).get()).data() as Booking;
export const service = async (id: string) => (await db().collection("services").doc(id).get()).data();
export const paymentsFor = async (jobId: string) => (await db().collection("payments").where("jobId", "==", jobId).get()).docs.map((d) => d.data());
export const invoicesFor = async (jobId: string) => (await db().collection("invoices").where("jobId", "==", jobId).get()).docs.map((d) => d.data());
export const auditFor = async (entityId: string, action: string) =>
  (await db().collection("auditLog").where("entityId", "==", entityId).where("action", "==", action).get()).docs.map((d) => d.data());
export const notificationsFor = async (userId: string) => (await db().collection("notifications").where("userId", "==", userId).get()).docs.map((d) => d.data());
