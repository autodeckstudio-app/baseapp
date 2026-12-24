/**
 * Book a visit (owner flow, 3 Dec 2026): the customer plans one or more services for a day and a time window.
 * Closed, past and full windows are refused, one open plan per car, and cancel or no-show frees the window.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { getPrivateFileUrl } from "../../functions/files/getPrivateFileUrl.js";
import { VISIT_WINDOW_CAP, type StudioConfig, type VisitRequestRead } from "@autodeck/core";
import { requestVisit, getVisitWindows, getExpectedVisits, updateVisitRequest, getMyVisitRequests, requestVisitForCustomer, issueVisitPhotoUploadUrl, attachVisitPhoto } from "../../functions/visit/visitRequests.js";

const db = getFirestore();
const T = "visit-req-tenant";
const S = `visit-req-studio-${Date.now()}`;
let seq = 0;
const uid = (p: string) => `${p}-${Date.now()}-${++seq}`;
const studioAuth = (u: string, studioId = S) => ({ uid: u, token: { role: "studio", tenantId: T, studioId } });
const customerAuth = (u: string) => ({ uid: u, token: { role: "customer", tenantId: T, studioId: null } });
const localDay = (offset: number) => new Date(Date.now() + 5.5 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TOMORROW = localDay(1);
const CLOSED = localDay(2);

async function seed() {
  const now = new Date().toISOString();
  const closedDow = new Date(`${CLOSED}T12:00:00Z`).getUTCDay();
  const hours = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d as 0, open: "10:00", close: "20:00", closed: d === closedDow }));
  await db.collection("studioConfig").doc(S).set({
    id: S, tenantId: T, studioId: S, name: "Visit test", timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 18, taxDescription: "GST 18%",
    operatingHours: hours, holidays: [], vehiclePlateRegex: ".*", slotIntervalMinutes: 30, maxAdvanceBookingDays: 30, cancellationWindowHours: 24, bays: [], updatedAt: now,
  } as unknown as StudioConfig);
  const svc = (id: string, priceOnRequest: boolean, extra: Record<string, unknown> = {}) => ({
    id, tenantId: T, name: id, category: "garage", brand: null, description: "x", basePrice: priceOnRequest ? 0 : 150000, priceOnRequest, currency: "INR",
    estimatedDurationMinutes: 60, warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null, vehicleCategoryPricing: [], requiredBayType: "general",
    membershipWashEligible: false, active: true, displayOrder: 0, createdAt: now, updatedAt: now, ...extra,
  });
  await db.collection("services").doc("vr-repairs").set(svc("vr-repairs", true));
  await db.collection("services").doc("vr-wash").set(svc("vr-wash", false));
  await db.collection("services").doc("vr-enquiry").set(svc("vr-enquiry", true, { catalogueEntryKind: "enquiry" }));
}
async function customer() {
  const now = new Date().toISOString();
  const customerId = uid("cust");
  await db.collection("customers").doc(customerId).set({ id: customerId, tenantId: T, authUid: customerId, name: "Visit Customer", phone: "+919800000002", notificationPrefs: { push: false, quietMode: false }, createdAt: now, updatedAt: now, deletedAt: null });
  const vehicleId = uid("veh");
  await db.collection("vehicles").doc(vehicleId).set({ id: vehicleId, tenantId: T, ownerId: customerId, registrationNumber: "GJ01VR" + String(seq).padStart(4, "0"), make: "Tata", model: "Nexon", year: 2024, color: "Grey", category: "suv", photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null });
  return { customerId, vehicleId };
}
const plan = (c: { customerId: string; vehicleId: string }, extra: Record<string, unknown> = {}) =>
  requestVisit.run({ data: { operationId: randomUUID(), studioId: S, vehicleId: c.vehicleId, serviceIds: ["vr-repairs", "vr-wash"], day: TOMORROW, window: "afternoon", problem: "Noise from the front left.", ...extra }, auth: customerAuth(c.customerId) } as never) as Promise<VisitRequestRead>;

describe("book a visit", () => {
  beforeAll(seed);

  it("plans several services for a window and shows on the studio's Expected list", async () => {
    const c = await customer();
    const r = await plan(c);
    expect(r.status).toBe("expected");
    expect(r.lines).toEqual([{ serviceId: "vr-repairs", name: "vr-repairs", inspection: true }, { serviceId: "vr-wash", name: "vr-wash", inspection: false }]);
    const list = (await getExpectedVisits.run({ data: { studioId: S, day: TOMORROW }, auth: studioAuth(uid("staff")) } as never)) as { requests: VisitRequestRead[] };
    expect(list.requests.map((x) => x.id)).toContain(r.id);
    await expect(getExpectedVisits.run({ data: { studioId: S }, auth: studioAuth(uid("staff"), "other") } as never)).rejects.toThrow(/Another studio/);
    const mine = (await getMyVisitRequests.run({ data: {}, auth: customerAuth(c.customerId) } as never)) as { requests: VisitRequestRead[] };
    expect(mine.requests[0]?.id).toBe(r.id);
    await expect(plan(c, { window: "morning" })).rejects.toThrow(/already has a planned visit/);
    const arrived = (await updateVisitRequest.run({ data: { id: r.id, expectedVersion: 1, operationId: randomUUID(), action: "arrived" }, auth: studioAuth(uid("staff")) } as never)) as VisitRequestRead;
    expect(arrived.status).toBe("arrived");
    // Here, but nothing saved yet: it stays on the list as not started until a job or a price exists.
    const seen = async () => ((await getExpectedVisits.run({ data: { studioId: S, day: TOMORROW }, auth: studioAuth(uid("staff")) } as never)) as { requests: VisitRequestRead[] }).requests.find((x) => x.id === r.id)?.started;
    const job = db.collection("jobs").doc(uid("job"));
    await job.set({ tenantId: T, vehicleId: c.vehicleId, createdAt: "2026-01-01T00:00:00.000Z" }); // an older visit does not count
    expect(await seen()).toBe(false);
    await db.collection("visitIntakes").doc(uid("intake")).set({ tenantId: T, vehicleId: c.vehicleId, createdAt: new Date().toISOString() });
    expect(await seen()).toBe(true);
  });

  it("takes one photo of the problem from the customer, readable by them and the studio only", async () => {
    const c = await customer();
    const r = await plan(c);
    const mine = customerAuth(c.customerId);
    const issue = (auth: unknown) => issueVisitPhotoUploadUrl.run({ data: { id: r.id, contentType: "image/jpeg" }, auth } as never) as Promise<{ path: string }>;
    const attach = (path: string, auth: unknown = mine) => attachVisitPhoto.run({ data: { id: r.id, path }, auth } as never);
    const other = await customer();
    await expect(issue(customerAuth(other.customerId))).rejects.toThrow(/not found/);
    const { path } = await issue(mine);
    await expect(attach(path)).rejects.toThrow(/not uploaded/);
    await getStorage().bucket().file(path).save(Buffer.from("x"), { metadata: { contentType: "image/jpeg", metadata: { customerId: c.customerId } } });
    await expect(attach(`${T}/customers/${other.customerId}/visits/x.jpg`)).rejects.toThrow(/issued for this visit/);
    expect(await attach(path)).toMatchObject({ photo: path, version: r.version + 1 });
    expect(await attach(path)).toMatchObject({ photo: path, version: r.version + 1 });
    const read = (auth: unknown) => getPrivateFileUrl.run({ data: { kind: "visitPhoto", id: r.id }, auth } as never);
    expect(await read(mine)).toMatchObject({ expiresInSeconds: 600 });
    expect(await read(studioAuth(uid("staff")))).toMatchObject({ expiresInSeconds: 600 });
    await expect(read(customerAuth(other.customerId))).rejects.toThrow(/Not your visit/);
    await expect(read(studioAuth(uid("staff"), "other"))).rejects.toThrow();
  });

  it("the office books for a customer who called and can cancel it again; staff and strangers' cars are refused", async () => {
    const c = await customer(), other = await customer();
    const admin = { uid: uid("admin"), token: { role: "admin", tenantId: T, studioId: null } };
    const book = (extra: Record<string, unknown> = {}, auth: unknown = admin) => requestVisitForCustomer.run({ data: { operationId: randomUUID(), studioId: S, customerId: c.customerId, vehicleId: c.vehicleId, serviceIds: ["vr-wash"], day: TOMORROW, window: "morning", ...extra }, auth } as never) as Promise<VisitRequestRead>;
    await expect(book({}, studioAuth(uid("staff")))).rejects.toThrow();
    await expect(book({ vehicleId: other.vehicleId })).rejects.toThrow(/current customer and one of their cars/);
    const r = await book();
    expect(r).toMatchObject({ customerId: c.customerId, status: "expected", window: "morning" });
    await expect(book()).rejects.toThrow(/already has a planned visit/);
    const mine = (await getMyVisitRequests.run({ data: {}, auth: customerAuth(c.customerId) } as never)) as { requests: VisitRequestRead[] };
    expect(mine.requests.map((x) => x.id)).toContain(r.id);
    expect(await updateVisitRequest.run({ data: { id: r.id, expectedVersion: r.version, operationId: randomUUID(), action: "withdraw" }, auth: admin } as never)).toMatchObject({ status: "withdrawn" });
  });

  it("refuses closed days, past or far days and enquiry-only services", async () => {
    const c = await customer();
    await expect(plan(c, { day: CLOSED })).rejects.toThrow(/closed/);
    await expect(plan(c, { day: localDay(-1) })).rejects.toThrow(/passed/);
    await expect(plan(c, { day: localDay(20) })).rejects.toThrow(/next 14 days/);
    await expect(plan(c, { serviceIds: ["vr-enquiry"] })).rejects.toThrow(/no longer available/);
  });

  it("fills a window at the cap, and a cancelled visit frees its place", async () => {
    const cars = await Promise.all(Array.from({ length: VISIT_WINDOW_CAP + 1 }, customer));
    const made: VisitRequestRead[] = [];
    for (const c of cars.slice(0, VISIT_WINDOW_CAP)) made.push(await plan(c, { window: "evening", serviceIds: ["vr-wash"] }));
    const last = cars[VISIT_WINDOW_CAP]!;
    await expect(plan(last, { window: "evening", serviceIds: ["vr-wash"] })).rejects.toThrow(/full/);
    const windows = (await getVisitWindows.run({ data: { studioId: S }, auth: customerAuth(last.customerId) } as never)) as { days: { day: string; windows: { window: string; issue: string | null }[] }[] };
    expect(windows.days.find((x) => x.day === TOMORROW)?.windows.find((w) => w.window === "evening")?.issue).toBe("full");
    expect(windows.days.find((x) => x.day === CLOSED)?.windows.every((w) => w.issue === "closed")).toBe(true);
    const first = made[0]!;
    await expect(updateVisitRequest.run({ data: { id: first.id, expectedVersion: 1, operationId: randomUUID(), action: "withdraw" }, auth: customerAuth(last.customerId) } as never)).rejects.toThrow(/another account/);
    await updateVisitRequest.run({ data: { id: first.id, expectedVersion: 1, operationId: randomUUID(), action: "withdraw" }, auth: customerAuth(cars[0]!.customerId) } as never);
    expect((await plan(last, { window: "evening", serviceIds: ["vr-wash"] })).status).toBe("expected");
  });
});
