/* Test doubles model Firestore transactions; endpoint ownership logic stays real. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ docs: {} as Record<string, any>, writes: [] as Array<{ path: string; value: any }>, next: 0 }));
vi.mock("../../middleware/rateLimit.js", () => ({ enforceRateLimit: vi.fn(), subjectFrom: () => "owner" }));
vi.mock("../../middleware/audit.js", () => ({ writeAuditLog: vi.fn() }));
vi.mock("firebase-admin/storage", () => ({ getStorage: vi.fn() }));
vi.mock("firebase-admin/firestore", () => {
  const ref = (path: string): any => ({ path, id: path.split("/").pop(), get: async () => snap(path) });
  const snap = (path: string): any => ({ ref:ref(path), exists: !!h.docs[path], data: () => h.docs[path] });
  const db: any = { collection: (path: string) => { const q: any = { where: () => q, limit: () => q, doc: (id?: string) => ref(`${path}/${id ?? `new-${++h.next}`}`), get: async () => ({ docs: [], empty: true }) };return q; },
    runTransaction: async (fn: any) => fn({ get: async (r: any) => r.path ? snap(r.path) : { docs: [], empty: true }, set: (r: any, value: any) => h.writes.push({ path: r.path, value }), update: (r: any, value: any) => h.writes.push({ path: r.path, value }) }) };
  return { getFirestore: () => db };
});
import { extractCustomerUser, extractUser, assertRole } from "../../middleware/auth.js";
import { createBooking } from "../../functions/booking/createBooking.js";
import { requestPickupDrop } from "../../functions/booking/pickupRequests.js";
import { expressInterest, markMyListingSold } from "../../functions/carsale/carsale.js";
import { rescheduleBooking } from "../../functions/booking/rescheduleBooking.js";
import { cancelBooking } from "../../functions/booking/cancelBooking.js";
vi.mock('../../lib/customer-identity.js',()=>({resolveCustomerDocId:async(_db:any,_c:any,_t:any,uid:string)=>uid,requireCustomerDocId:async(_db:any,_c:any,_t:any,uid:string)=>uid}));
const req = (payload: any, role = "studio"): any => ({ data: payload, auth: { uid: "staff", token: { role, tenantId: "tenant", studioId: "studio", email: "staff@example.com" } } });
beforeEach(() => { h.docs = {}; h.writes = []; h.next = 0; });
describe("additive customer capability", () => {
  it("does not demote persisted claims or grant staff roles to customers", () => {
    const r = req({});expect(extractCustomerUser(r).claims.role).toBe("customer");expect(extractUser(r).claims.role).toBe("studio");
    expect(() => assertRole(extractUser(req({}, "customer")), "studio", "admin")).toThrow();
  });
  it("staff can book their own car but cannot book someone else's", async () => {
    h.docs["services/svc"] = { name: "Wash", tenantId: "tenant", active: true, basePrice: 0, requiredBayType: "wash", estimatedDurationMinutes: 30, vehicleCategoryPricing: [] };
    const hours = Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "09:00", close: "21:00", closed: false }));
    h.docs["studioConfig/studio"] = { tenantId: "tenant", bays: [{ id: "bay", active: true, bayType: "wash" }], operatingHours: hours, holidays: [], timezone: "Asia/Kolkata", taxRatePercent: 0, taxDescription: "GST", currency: "INR" };
    h.docs["vehicles/car"] = { ownerId: "staff", tenantId: "tenant", registrationNumber: "MH40CQ3182", make: "Maruti", model: "Swift", year: 2022, color: "White" };
    const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const data = { serviceId: "svc", vehicleId: "car", vehicleCategory: "hatchback", studioId: "studio", scheduledDate: date, scheduledTime: "11:00", idempotencyKey: "own" };
    const result: any = await createBooking.run(req(data));expect(result.booking.customerId).toBe("staff");
    h.docs["vehicles/car"].ownerId = "other";
    await expect(createBooking.run(req({ ...data, idempotencyKey: "other" }))).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("staff can request pickup only for their own booking", async () => {
    h.docs["bookings/b"] = { customerId: "staff", tenantId: "tenant", studioId: "studio" };
    expect((await requestPickupDrop.run(req({ bookingId: "b", kind: "pickup", address: "Disposable test address" })) as any).request.customerId).toBe("staff");
    h.docs["bookings/b"].customerId = "other";
    await expect(requestPickupDrop.run(req({ bookingId: "b", kind: "pickup", address: "Disposable test address" }))).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("staff interest creates only a self-owned lead, never buyerId supplied by client", async () => {
    h.docs["carListings/l"] = { id: "l", tenantId: "tenant", studioId: "studio", sellerId: "other", status: "live" };
    h.docs["customers/staff"] = { name: "Staff customer" };
    await expressInterest.run(req({ listingId: "l", kind: "interest", phone: "9876543210" }));
    expect(h.writes.find((x) => x.path.startsWith("carLeads/"))?.value.buyerId).toBe("staff");
    await expect(expressInterest.run(req({ listingId: "l", kind: "interest", phone: "9876543210", buyerId: "other" }))).rejects.toMatchObject({ code: "invalid-argument" });
    h.docs["carListings/l"].tenantId = "other-tenant";
    await expect(expressInterest.run(req({ listingId: "l", kind: "interest", phone: "9876543210" }))).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("staff self-service cannot mark another seller's listing sold", async () => {
    h.docs["carListings/l"] = { tenantId: "tenant", sellerId: "other", status: "live" };
    await expect(markMyListingSold.run(req({ listingId: "l" }))).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("customer context applies ownership and cancellation limits to staff", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-01-01T04:00:00.000Z"));
    try {
      h.docs["customers/staff"]={id:"staff",authUid:"staff",tenantId:"tenant"};
      h.docs["bookings/b"] = { tenantId: "tenant", customerId: "other", studioId: "studio", status: "CONFIRMED" };
      await expect(cancelBooking.run(req({ bookingId: "b", reason: "test", customerContext: true }))).rejects.toMatchObject({ code: "permission-denied" });
      h.docs["bookings/b"] = { ...h.docs["bookings/b"], customerId: "staff", scheduledAt: new Date(Date.now() + 3600000).toISOString(), scheduledDate: new Date().toISOString().slice(0,10) };
      // Owner decision 20 Oct 4:35 PM: same-day online cancel is allowed (Rs 100 inside 4 hours); the old day-before block is gone.
      const err = await cancelBooking.run(req({ bookingId: "b", reason: "test", customerContext: true })).then(() => null, (x: unknown) => x as { message?: string });
      expect(String(err?.message ?? "")).not.toContain("until the day before");
    } finally { vi.useRealTimers(); }
  });
});

describe("the car did not come at the booked time (owner, 25 Dec 2026)", () => {
  // 5 Nov 2026, booked for 10:30. The studio closes at 9 pm.
  const at = (clock: string) => vi.useFakeTimers({ now: new Date(`2026-11-05T${clock}:00+05:30`), toFake: ["Date"] });
  afterEach(() => { vi.useRealTimers(); });
  function booked(extra: Record<string, unknown> = {}) {
    h.docs["customers/staff"]={id:"staff",authUid:"staff",tenantId:"tenant"};
    h.docs["bookings/b"] = { id: "b", tenantId: "tenant", customerId: "staff", studioId: "studio", status: "CONFIRMED", scheduledAt: "2026-11-05T05:00:00.000Z", serviceId: "svc", rescheduleCount: 3, ...extra };
    h.docs["services/svc"] = { name: "Wash", tenantId: "tenant", active: true, requiredBayType: "wash", estimatedDurationMinutes: 30 };
    h.docs["studioConfig/studio"] = { tenantId: "tenant", bays: [{ id: "bay", active: true, bayType: "wash" }], operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "09:00", close: "21:00", closed: false })), holidays: [], timezone: "Asia/Kolkata" };
  }
  const move = (role: string, newDate: string, newTime: string) => rescheduleBooking.run(req({ bookingId: "b", newDate, newTime, idempotencyKey: "late", ...(role === "customer" ? { customerContext: true } : {}) }, role)) as any;
  it.each(["customer", "studio", "admin"])("%s moves it to later the same day, without using up a change", async (role) => {
    booked(); at("12:00");
    const { booking } = await move(role, "2026-11-05", "15:00");
    expect(booking).toMatchObject({ scheduledDate: "2026-11-05", scheduledTime: "15:00", rescheduleCount: 3 });
  });
  it("another day is the office's call only", async () => {
    booked(); at("12:00");
    await expect(move("studio", "2026-11-06", "11:00")).rejects.toThrow(/ask the office/);
    await expect(move("customer", "2026-11-06", "11:00")).rejects.toMatchObject({ code: "failed-precondition" });
    expect((await move("admin", "2026-11-06", "11:00")).booking.scheduledDate).toBe("2026-11-06");
  });
  it("after closing time the customer's visit is over; the office can still bring it back", async () => {
    booked({ missedAt: "2026-11-05T15:30:00Z" }); at("21:30");
    await expect(move("customer", "2026-11-06", "11:00")).rejects.toThrow(/ended at closing time/);
    expect((await move("admin", "2026-11-06", "11:00")).booking).toMatchObject({ missedAt: null, missedForScheduledAt: null, rescheduleCount: 3 });
  });
});

describe("staff re-slot guards", () => {
  function setup() {
    h.docs["bookings/b"] = { id: "b", tenantId: "tenant", customerId: "customer", studioId: "studio", status: "CONFIRMED", scheduledAt: new Date(Date.now() + 86400000).toISOString(), serviceId: "svc", rescheduleCount: 0 };
    h.docs["services/svc"] = { name: "Wash", tenantId: "tenant", active: true, requiredBayType: "wash", estimatedDurationMinutes: 30 };
    h.docs["studioConfig/studio"] = { tenantId: "tenant", bays: [{ id: "bay", active: true, bayType: "wash" }], operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "09:00", close: "21:00", closed: false })), holidays: [], timezone: "Asia/Kolkata" };
    return { bookingId: "b", newDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), newTime: "11:00", idempotencyKey: "staff-slot" };
  }
  it("allows staff to move another customer's coming booking into an offered slot", async () => {
    const data = setup();
    const result: any = await rescheduleBooking.run(req(data));
    expect(result.booking.scheduledTime).toBe("11:00");
    expect(result.booking.rescheduleCount).toBe(1);
  });
  it.each(["08:00", "21:00", "11:07"])("rejects non-offered time %s", async time => {
    const data = setup();
    await expect(rescheduleBooking.run(req({ ...data, newTime: time }))).rejects.toMatchObject({ code: "resource-exhausted" });
  });
  it("rejects closed days", async () => {
    const data = setup(); h.docs["studioConfig/studio"].holidays = [data.newDate];
    await expect(rescheduleBooking.run(req(data))).rejects.toMatchObject({ code: "resource-exhausted" });
  });
  it("rejects a booking whose car is already received", async () => {
    const data = setup(); h.docs["bookings/b"].status = "ACTIVE";
    await expect(rescheduleBooking.run(req(data))).rejects.toMatchObject({ code: "failed-precondition" });
  });
});
