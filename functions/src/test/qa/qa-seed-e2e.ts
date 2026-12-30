/**
 * ZZ-QA seed for the browser tests (scripts/qa.mjs runs it inside the emulators).
 *
 *   tsx functions/src/test/qa/qa-seed-e2e.ts
 *
 * Refuses to run unless every Firebase target is an emulator and the project id
 * starts with demo-, so it can never write to a live project.
 *
 * Writes, under the real tenant id the apps use:
 *   - studio settings for the main studio, with bays
 *   - a full copy of the live catalogue (fixtures/final-73-catalogue-offline.json)
 *   - one admin, one staff (studio role), two customers, each signed in through
 *     the Auth emulator's Google page by email
 *   - cars for both customers
 *   - scenario data built with the real Cloud Functions:
 *       A: admin booked a wash for customer A today, staff checked it in,
 *          started work and edited the price (Price changes log row). From 22:00
 *          IST no wash slot is left today, so the visit is seeded as a car already
 *          in the bay: booked for an hour ago, still in progress (qa-seed-scenario-a.ts).
 *       B: a quote-on-request garage walk-in for customer B with the quote sent
 * Prints the ids as JSON on the last line for the Playwright specs.
 */
import "../emulator-setup";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { FIRST_TENANT_ID as T, FIRST_STUDIO_ID as S, type Booking, type Service, type ServiceJob } from "@autodeck/core";
import fixture from "../fixtures/final-73-catalogue-offline.json";
import { createBooking } from "../../functions/booking/createBooking.js";
import { createWalkinJob } from "../../functions/job/createWalkinJob.js";
import { setJobPrices } from "../../functions/job/setJobPrices.js";
import { submitQuoteDraft, decideQuoteDraft } from "../../functions/booking/garageQuote.js";
import { stageFixture as advanceJobStatus } from "../emulator/stage-fixture.js";
import { BAY_RESERVATIONS } from "../../lib/bay-reservations.js";
import { hashPin } from "../../lib/staff-pin.js";
import { istSlot, scenarioAPlan } from "./qa-seed-scenario-a.js";

/** Emulator-only staff sign-in for the browser tests. */
export const QA_STAFF_PIN = { phone: "9800000201", pin: "4826" } as const;

const guard = () => {
  const p = process.env["GCLOUD_PROJECT"] ?? "";
  const ok = p.startsWith("demo-") && !!process.env["FIRESTORE_EMULATOR_HOST"] && !!process.env["FIREBASE_AUTH_EMULATOR_HOST"];
  if (!ok) throw new Error(`Refusing to seed: project "${p}" is not a demo- emulator project.`);
};

export const QA_USERS = {
  admin: { uid: "zzqa-admin", email: "zzqa-admin@autodeck-qa.test", name: "ZZ-QA Admin", role: "admin" as const },
  staff: { uid: "zzqa-staff", email: "zzqa-staff@autodeck-qa.test", name: "ZZ-QA Staff", role: "studio" as const },
  customerA: { uid: "zzqa-cust-a", email: "zzqa-customer-a@autodeck-qa.test", name: "ZZ-QA Customer A", role: "customer" as const },
  customerB: { uid: "zzqa-cust-b", email: "zzqa-customer-b@autodeck-qa.test", name: "ZZ-QA Customer B", role: "customer" as const },
};

/**
 * The seeded car is already in the bay: one visit time, an hour ago, on the booking, the
 * job and the bay reservations it holds. The job stays in progress and over its planned
 * end, which is what Studio Today's late lane and the customer's Track view must show.
 * Returns the visit date in IST for the seed output.
 */
async function moveVisitIntoTheBay(db: Firestore, bookingId: string, jobId: string, startAtIso: string): Promise<string> {
  const job = (await db.collection("jobs").doc(jobId).get()).data() as ServiceJob;
  const durationMs = Date.parse(job.estimatedEndAt) - Date.parse(job.scheduledAt);
  const startAt = new Date(startAtIso);
  const endAt = new Date(startAt.getTime() + durationMs);
  const start = istSlot(startAt);
  const end = istSlot(endAt);
  const deltaMs = startAt.getTime() - Date.parse(job.scheduledAt);
  const shift = (iso: unknown) => (typeof iso === "string" && Number.isFinite(Date.parse(iso)) ? new Date(Date.parse(iso) + deltaMs).toISOString() : iso);
  await db.collection("bookings").doc(bookingId).update({ scheduledAt: startAt.toISOString(), scheduledDate: start.date, scheduledTime: start.time, estimatedEndAt: endAt.toISOString(), estimatedEndDate: end.date, estimatedEndTime: end.time });
  await db.collection("jobs").doc(jobId).update({ scheduledAt: startAt.toISOString(), scheduledDate: start.date, estimatedEndAt: endAt.toISOString(), estimatedEndDate: end.date });
  const reservations = await db.collection(BAY_RESERVATIONS).where("bookingId", "==", bookingId).get();
  for (const r of reservations.docs) await r.ref.update({ startAt: shift(r.get("startAt")), endAt: shift(r.get("endAt")), blockedUntil: shift(r.get("blockedUntil")) });
  return start.date;
}

async function main() {
  guard();
  const db = getFirestore();
  const auth = getAuth();
  const now = new Date().toISOString();

  for (const u of Object.values(QA_USERS)) {
    await auth.deleteUser(u.uid).catch(() => undefined);
    await auth.createUser({ uid: u.uid, email: u.email, emailVerified: true, displayName: u.name });
    await auth.updateUser(u.uid, { providerToLink: { providerId: "google.com", uid: `google-${u.uid}`, email: u.email, displayName: u.name } });
    await auth.setCustomUserClaims(u.uid, { role: u.role, tenantId: T, studioId: u.role === "studio" ? S : null });
  }
  for (const u of [QA_USERS.admin, QA_USERS.staff]) {
    const pin = u.role === "studio" ? { phone: QA_STAFF_PIN.phone, phoneKey: QA_STAFF_PIN.phone, pinSet: true } : { phone: null };
    await db.collection("employees").doc(u.uid).set({ id: u.uid, tenantId: T, studioId: u.role === "studio" ? S : null, authUid: u.uid, name: u.name, email: u.email, ...pin, role: u.role, active: true, createdAt: now, updatedAt: now });
  }
  // Staff sign in to the studio app with mobile + PIN (no Google). Test-only PIN for the emulator.
  await db.collection("staffPins").doc(QA_USERS.staff.uid).set({ tenantId: T, employeeId: QA_USERS.staff.uid, hash: await hashPin(QA_STAFF_PIN.pin), failed: 0, lockedUntil: null, updatedAt: now });
  const cars: Record<string, string> = {};
  for (const [k, u] of [["A", QA_USERS.customerA], ["B", QA_USERS.customerB]] as const) {
    await db.collection("customers").doc(u.uid).set({ id: u.uid, tenantId: T, authUid: u.uid, name: u.name, email: u.email, phone: k === "A" ? "+919800000101" : "+919800000102", notificationPrefs: { push: false, quietMode: false }, createdAt: now, updatedAt: now, deletedAt: null });
    const vid = `zzqa-car-${k.toLowerCase()}`;
    cars[k] = vid;
    await db.collection("vehicles").doc(vid).set({ id: vid, tenantId: T, ownerId: u.uid, registrationNumber: `ZZ01QA000${k === "A" ? 1 : 2}`, make: "Hyundai", model: "Creta", year: 2023, color: "White", category: "suv", photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null });
  }

  const allDays = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, open: "00:00", close: "23:59", closed: false }));
  await db.collection("studioConfig").doc(S).set({
    id: S, tenantId: T, studioId: S, name: "ZZ-QA AutoDeck Ahmedabad", timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 18, taxDescription: "GST 18%",
    operatingHours: allDays, holidays: [], vehiclePlateRegex: ".*", slotIntervalMinutes: 30, maxAdvanceBookingDays: 30, cancellationWindowHours: 24,
    bays: Array.from({ length: 15 }, (_, i) => ({ id: `${S}-qa-bay-${i + 1}`, tenantId: T, studioId: S, name: `Bay ${i + 1}`, bayType: i < 6 ? "general" : i < 12 ? "wash" : "protection", active: true })),
    updatedAt: now,
  });
  const services = (fixture.live as unknown as Array<Service & { _docId?: string }>).map(({ _docId, ...s }) => ({ ...s, tenantId: T }) as Service);
  for (const s of services) await db.collection("services").doc(s.id).set(s);
  // Washes in the catalogue copy are one fixed price for every car size.
  const wash = services.find((s) => s.active && s.category === "washing" && !s.priceOnRequest && /regular wash/i.test(s.name))
    ?? services.find((s) => s.active && s.category === "washing" && !s.priceOnRequest);
  const garage = services.find((s) => s.active && s.category === "garage" && s.priceOnRequest === true);
  if (!wash || !garage) throw new Error("Catalogue copy has no active wash or quote-on-request garage service.");

  const as = (u: (typeof QA_USERS)[keyof typeof QA_USERS]) => ({ uid: u.uid, token: { role: u.role, tenantId: T, studioId: u.role === "studio" ? S : null, email: u.email, name: u.name } });
  const run = <R>(fn: { run: (r: never) => unknown }, who: ReturnType<typeof as>, data: unknown) => fn.run({ data, auth: who, rawRequest: { headers: {}, ip: "127.0.0.1" } } as never) as Promise<R>;

  // Scenario A: admin books customer A, staff check the car in, start work and edit
  // the price. Late in the day the visit is seeded as a car already in the bay, so
  // Studio Today (today's visits only) has the car to show at every hour of the run.
  const plan = scenarioAPlan(new Date(), { inBay: process.env["QA_SEED_IN_BAY"] === "1" });
  const a = await run<{ booking: Booking }>(createBooking, as(QA_USERS.admin), { serviceId: wash.id, vehicleId: cars["A"], vehicleCategory: "suv", studioId: S, scheduledDate: plan.bookDate, scheduledTime: plan.bookTime, idempotencyKey: `zzqa-${Date.now()}`, onBehalfOfCustomerId: QA_USERS.customerA.uid, payMode: "studio" });
  const jobA = (await db.collection("jobs").where("bookingId", "==", a.booking.id).limit(1).get()).docs[0]!.data() as ServiceJob;
  await advanceJobStatus.run({ data: { jobId: jobA.id }, auth: as(QA_USERS.staff) } as never);
  await advanceJobStatus.run({ data: { jobId: jobA.id }, auth: as(QA_USERS.staff) } as never);
  await run(setJobPrices, as(QA_USERS.staff), { jobId: jobA.id, mainPaise: (jobA.priceBreakdown.basePrice + jobA.priceBreakdown.scopeAdjustment) + 10000, reason: "ZZ-QA extra pre-wash" });
  const visitDate = plan.inBay ? await moveVisitIntoTheBay(db, a.booking.id, jobA.id, plan.startAt) : plan.bookDate;

  // Scenario B: quote-on-request garage walk-in for customer B, quote sent.
  const b = await run<{ job: ServiceJob }>(createWalkinJob, as(QA_USERS.staff), { serviceId: garage.id, vehicleId: cars["B"], vehicleCategory: "suv", bayId: `${S}-qa-bay-1`, customerId: QA_USERS.customerB.uid, studioId: S });
  await run(submitQuoteDraft, as(QA_USERS.staff), { bookingId: b.job.bookingId, expectedRevision: 0, lines: [{ kind: "part", label: "ZZ-QA brake pads", amountPaise: 240000 }, { kind: "labour", label: "ZZ-QA fitting", amountPaise: 60000 }], findings: "ZZ-QA pads at 2 mm" });
  await run(decideQuoteDraft, as(QA_USERS.admin), { bookingId: b.job.bookingId, revision: 1, decision: "send" });

  const final = (await db.collection("jobs").doc(jobA.id).get()).data() as ServiceJob;
  console.log(JSON.stringify({ users: QA_USERS, staffPin: QA_STAFF_PIN, scenarioA: { bookingId: a.booking.id, jobId: jobA.id, reg: "ZZ01QA0001", totalPaise: final.totalAmount, date: visitDate, inBay: plan.inBay }, scenarioB: { bookingId: b.job.bookingId, jobId: b.job.id, reg: "ZZ01QA0002", quotePaise: 300000 } }));
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
