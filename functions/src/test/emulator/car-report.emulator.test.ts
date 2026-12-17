import { it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { getMyCarReportLink, setCarReportLink } from "../../functions/car-report/car-report-link.js";
import { getCarReport } from "../../functions/car-report/getCarReport.js";

const db = getFirestore();
beforeAll(() => { if (!process.env["FIRESTORE_EMULATOR_HOST"] || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw new Error("demo emulator required"); });

beforeEach(() => vi.stubEnv("CAR_REPORT_RELEASE_ENABLED", "true"));
afterEach(() => vi.unstubAllEnvs());

let n = 0;
const auth = (uid: string, tenantId: string) => ({ uid, token: { role: "customer", tenantId, studioId: null } });
const call = (fn: { run: (r: never) => Promise<unknown> }, data: unknown, a?: ReturnType<typeof auth>) =>
  fn.run({ data, auth: a, rawRequest: { headers: {}, ip: `10.0.0.${n++ % 250}` } } as never) as Promise<any>;

async function setup() {
  const tenantId = `rep-t-${Date.now()}-${n++}`;
  const uid = `rep-c-${n++}`;
  const vehicleId = `rep-v-${n++}`;
  const now = new Date().toISOString();
  await db.collection("customers").doc(uid).set({ id: uid, tenantId, authUid: uid, name: "Seller", phone: "+919800000111", createdAt: now });
  await db.collection("vehicles").doc(vehicleId).set({ id: vehicleId, tenantId, ownerId: uid, registrationNumber: "GJ01AB1234", make: "Hyundai", model: "Creta", year: 2023, color: "White", category: null, photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null });
  const job = (id: string, status: string, sealedAt: string | null, extra: object = {}) =>
    db.collection("jobs").doc(id).set({ id, tenantId, customerId: uid, vehicleId, status, sealedAt, createdAt: sealedAt ?? now, serviceId: "x", totalAmount: 150000, lines: [{ serviceId: "x", name: "Foam wash", price: 150000, durationMinutes: 60 }], ...extra });
  await job(`${vehicleId}-j1`, "DELIVERED", "2025-03-10T10:00:00.000Z");
  await job(`${vehicleId}-j2`, "DELIVERED", "2026-06-01T10:00:00.000Z");
  await job(`${vehicleId}-j3`, "IN_PROGRESS", null);
  await db.collection("invoices").doc(`${vehicleId}-i2`).set({ jobId: `${vehicleId}-j2`, tenantId, customerId: uid, vehicleId, status: "paid", total: 4500000, lineItems: [{ serviceName: "Ceramic coating", total: 4500000 }, { description: "Pickup fee", total: 0 }] });
  await db.collection(`vehicles/${vehicleId}/protections`).doc("p1").set({ tenantId, vehicleId, customerId: uid, kind: "ceramic", expiryDate: "2029-06-01", status: "verified", source: "autodeck" });
  await db.collection(`vehicles/${vehicleId}/protections`).doc("p2").set({ tenantId, vehicleId, customerId: uid, kind: "ppf", expiryDate: "2030-01-01", status: "unverified", source: "customer" });
  return { tenantId, vehicleId, customer: auth(uid, tenantId) };
}

it("shares a report with finished visits only, hides prices unless turned on, and keeps the same link", async () => {
  const s = await setup();
  expect(await call(getMyCarReportLink, { vehicleId: s.vehicleId }, s.customer)).toEqual({ token: null, showPrices: false, expiresAt: null });
  const on = await call(setCarReportLink, { vehicleId: s.vehicleId, share: true, showPrices: false }, s.customer);
  expect(on.token).toMatch(/^[A-Za-z0-9_-]{43}$/);

  const report = await call(getCarReport, { token: on.token });
  expect(report.car).toEqual({ make: "Hyundai", model: "Creta", year: 2023, plate: "GJ01AB1234" });
  expect(report.visitCount).toBe(2);
  expect(report.since).toBe("2025-03-10T10:00:00.000Z");
  expect(report.visits[0]).toEqual({ date: "2026-06-01T10:00:00.000Z", services: ["Ceramic coating"], totalPaise: null });
  expect(report.visits[1].services).toEqual(["Foam wash"]);
  expect(report.cover).toEqual([{ label: "Ceramic coating", until: "2029-06-01" }]);
  expect(JSON.stringify(report)).not.toMatch(/Seller|9800000111/);

  const again = await call(setCarReportLink, { vehicleId: s.vehicleId, share: true, showPrices: true }, s.customer);
  expect(again.token).toBe(on.token);
  expect((await call(getCarReport, { token: on.token })).visits[0].totalPaise).toBe(4500000);
  expect((await call(getMyCarReportLink, { vehicleId: s.vehicleId }, s.customer)).showPrices).toBe(true);
});

it("stops sharing: the old link reads as gone, and a new share makes a new link", async () => {
  const s = await setup();
  const on = await call(setCarReportLink, { vehicleId: s.vehicleId, share: true, showPrices: false }, s.customer);
  await call(setCarReportLink, { vehicleId: s.vehicleId, share: false, showPrices: false }, s.customer);
  await expect(call(getCarReport, { token: on.token })).rejects.toThrow(/expired or was turned off/);
  const next = await call(setCarReportLink, { vehicleId: s.vehicleId, share: true, showPrices: false }, s.customer);
  expect(next.token).not.toBe(on.token);
  await expect(call(getCarReport, { token: "x".repeat(43) })).rejects.toThrow(/expired or was turned off/);
});

it("only the owner can share a car, and a car that changes hands stops sharing", async () => {
  const s = await setup();
  const other = auth(`rep-other-${n++}`, s.tenantId);
  await db.collection("customers").doc(other.uid).set({ id: other.uid, tenantId: s.tenantId, authUid: other.uid, name: "Other", phone: "+919800000222", createdAt: new Date().toISOString() });
  await expect(call(setCarReportLink, { vehicleId: s.vehicleId, share: true, showPrices: false }, other)).rejects.toThrow(/Car not found/);
  const on = await call(setCarReportLink, { vehicleId: s.vehicleId, share: true, showPrices: false }, s.customer);
  await db.collection("vehicles").doc(s.vehicleId).update({ ownerId: other.uid });
  await expect(call(getCarReport, { token: on.token })).rejects.toThrow(/expired or was turned off/);
});

it("does not serve an existing valid token or allow link management with the release off by default", async () => {
  const s = await setup();
  const req = { vehicleId: s.vehicleId, share: true, showPrices: false };
  const on = await call(setCarReportLink, req, s.customer);
  expect((await call(getCarReport, { token: on.token })).visitCount).toBe(2);
  const links = db.collection("carReportLinks").where("tenantId", "==", s.tenantId);
  const before = (await links.get()).docs.map((d) => d.data());

  vi.stubEnv("CAR_REPORT_RELEASE_ENABLED", undefined);
  await expect(call(getCarReport, { token: on.token })).rejects.toMatchObject({ code: "not-found" });
  await expect(call(getCarReport, { token: on.token }, s.customer)).rejects.toMatchObject({ code: "not-found" });
  await expect(call(getMyCarReportLink, { vehicleId: s.vehicleId }, s.customer)).rejects.toMatchObject({ code: "failed-precondition" });
  await expect(call(setCarReportLink, { ...req, showPrices: true }, s.customer)).rejects.toMatchObject({ code: "failed-precondition" });
  expect((await links.get()).docs.map((d) => d.data())).toEqual(before);
});
