import { describe, expect, it, vi } from "vitest";
import type { Firestore } from "firebase-admin/firestore";
import { flagMissedBookings } from "../../lib/missed-bookings.js";

// The audit line of a closed payment needs a real database; here only the visit and the payment are checked.
vi.mock("../../middleware/audit.js", () => ({ writeAuditLog: () => undefined }));

function fakeDb(bookings: Array<Record<string, unknown> & { id: string }>, concurrentStatus?: string, jobStatus?: string, washUsed = false, payments: Array<Record<string, unknown> & { id: string }> = []) {
  const audit = new Map<string, Record<string, unknown>>();
  const rows = new Map(bookings.map(b => [b.id, { ...b }]));
  const membership = { washesUsed: 2 };
  const job = { id: "job", status: jobStatus, statusHistory: [] };
  const ref = (name: string, id: string) => ({ name, id });
  const db = {
    collection: (name: string) => ({
      where: () => ({ limit: () => ({ query: name }), get: async () => ({ docs: bookings.map(b => ({ id: b.id, ref: ref(name, b.id), data: () => b })) }) }),
      doc: (id: string) => ref(name, id),
    }),
    runTransaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({
      get: async (r: { name?: string; id?: string; query?: string }) => {
        if (r.query === "payments") return { docs: payments.map(p => ({ data: () => p })) };
        if (!r.id) return { docs: jobStatus ? [{ ref: ref("jobs", "job"), data: () => job }] : [] };
        if (r.name === "memberships") return { exists: washUsed, data: () => membership };
        const v = r.name === "bookings" ? rows.get(r.id) : audit.get(r.id);
        return { exists: !!v, data: () => r.name === "bookings" && concurrentStatus ? { ...v, status: concurrentStatus } : v };
      },
      update: (r: { name: string; id: string }, data: Record<string, unknown>) => Object.assign(r.name === "memberships" ? membership : r.name === "jobs" ? job : r.name === "payments" ? payments.find(p => p.id === r.id)! : rows.get(r.id)!, data),
      set: (r: { id: string }, data: Record<string, unknown>) => audit.set(r.id, data),
      create: (r: { id: string }, data: Record<string, unknown>) => audit.set(r.id, data),
    }),
  };
  return { db: db as unknown as Firestore, audit, rows, job, membership };
}
const NOW = Date.parse("2026-10-05T15:30:00Z");
const base = { tenantId: "t", studioId: "s", scheduledAt: "2026-10-05T06:00:00Z", status: "CONFIRMED" };
describe("flagMissedBookings", () => {
  it("auto-cancels and notifies once per missed slot, including older than 72 hours", async () => {
    const { db, audit, rows } = fakeDb([{ id: "b1", ...base }, { id: "old", ...base, scheduledAt: "2026-10-01T06:00:00Z" }, { id: "active", ...base, status: "ACTIVE" }, { id: "future", ...base, scheduledAt: "2026-10-06T06:00:00Z" }]);
    expect((await flagMissedBookings(db, NOW)).flagged).toBe(2);
    expect(rows.get("b1")?.["missedForScheduledAt"]).toBe(base.scheduledAt);
    expect(rows.get("b1")?.["status"]).toBe("CANCELLED");
    expect(rows.get("b1")?.["cancellationReason"]).toContain("Auto-cancelled:");
    expect(audit.size).toBe(2);
    expect((await flagMissedBookings(db, NOW)).flagged).toBe(0);
  });
  it("does nothing before close", async () => {
    const { db, audit } = fakeDb([{ id: "b1", ...base }]);
    expect((await flagMissedBookings(db, NOW - 1)).flagged).toBe(0);
    expect(audit.size).toBe(0);
  });
  it("rechecks arrival inside the transaction", async () => {
    const { db, audit, rows } = fakeDb([{ id: "b1", ...base }], "ACTIVE");
    expect((await flagMissedBookings(db, NOW)).flagged).toBe(0);
    expect(audit.size).toBe(0);
    expect(rows.get("b1")?.["missedAt"]).toBeUndefined();
  });
});

describe("auto-cancel related state", () => {
  it("cancels the waiting job and restores a consumed wash exactly once", async () => {
    const { db, rows, job, membership } = fakeDb([{ id: "b1", ...base, membershipId: "m", membershipWashUsed: true }], undefined, "PENDING_VEHICLE", true);
    expect((await flagMissedBookings(db, NOW)).flagged).toBe(1);
    expect(rows.get("b1")?.["status"]).toBe("CANCELLED");
    expect(job.status).toBe("CANCELLED");
    expect(job.statusHistory).toHaveLength(1);
    expect(membership.washesUsed).toBe(1);
    await flagMissedBookings(db, NOW);
    expect(membership.washesUsed).toBe(1);
  });
  it("protects a vehicle that has arrived and is waiting for a bay", async () => {
    const { db, rows } = fakeDb([{ id: "b1", ...base }], undefined, "STANDBY");
    expect((await flagMissedBookings(db, NOW)).flagged).toBe(0);
    expect(rows.get("b1")?.["status"]).toBe("CONFIRMED");
  });
});

describe("missed booking with an unpaid online payment", () => {
  const open = (id: string) => ({ id, tenantId: "t", studioId: "s", bookingId: "b1", method: "razorpay_payment_link", status: "pending", razorpayPaymentLinkId: `link-${id}` });
  it("ends the visit, closes the payment and its link, and owes nothing", async () => {
    const p = open("p1"), closed: string[] = [];
    const { db, rows } = fakeDb([{ id: "b1", ...base, cancelIntent: undefined }], undefined, "PENDING_VEHICLE", false, [p]);
    expect(await flagMissedBookings(db, NOW, async (id) => { closed.push(id); })).toEqual({ flagged: 1, kept: 0, failed: 0 });
    expect(rows.get("b1")).toMatchObject({ status: "CANCELLED", cancelledBy: "system" });
    expect(rows.get("b1")?.["cancellationFeePaise"]).toBeUndefined();
    expect(p.status).toBe("cancelled");
    expect(closed).toEqual(["link-p1"]);
  });
  it("a link that cannot be closed does not keep the visit open", async () => {
    const { db, rows } = fakeDb([{ id: "b1", ...base }], undefined, "PENDING_VEHICLE", false, [open("p1")]);
    expect((await flagMissedBookings(db, NOW, async () => { throw new Error("network down"); })).flagged).toBe(1);
    expect(rows.get("b1")?.["status"]).toBe("CANCELLED");
  });
});

describe("a visit that waits for a new time (owner, 25 Dec 2026)", () => {
  it.each([
    ["protection, unpaid", { cancelCategories: ["ppf"] }],
    ["garage, unpaid", { cancelCategories: ["garage"] }],
    ["a wash that is paid", { cancelCategories: ["washing"], paymentStatus: "paid" }],
    ["a wash with an advance", { cancelCategories: ["washing"], advancePaidAt: "2026-10-01T00:00:00Z" }],
  ])("%s stays booked, gives its bay back, and is settled once", async (_name, more) => {
    const { db, rows, job, audit } = fakeDb([{ id: "b1", ...base, bayId: "bay-1", ...more }], undefined, "PENDING_VEHICLE");
    expect(await flagMissedBookings(db, NOW)).toEqual({ flagged: 0, kept: 1, failed: 0 });
    expect(rows.get("b1")).toMatchObject({ status: "CONFIRMED", bayId: "", waitingSince: new Date(NOW).toISOString() });
    expect(job).toMatchObject({ status: "PENDING_VEHICLE", bayId: "" });
    expect([...audit.values()].map((x) => x["action"])).toEqual(["booking.missed"]);
    expect(await flagMissedBookings(db, NOW + 86_400_000)).toEqual({ flagged: 0, kept: 0, failed: 0 });
  });
  it("an unpaid wash still ends that day, and so does a visit the customer had already asked to cancel", async () => {
    const wash = fakeDb([{ id: "b1", ...base, cancelCategories: ["washing"] }]);
    expect(await flagMissedBookings(wash.db, NOW)).toEqual({ flagged: 1, kept: 0, failed: 0 });
    const asked = fakeDb([{ id: "b1", ...base, cancelCategories: ["ppf"], cancelIntent: { state: "needs_review", requestedAt: "2026-10-04T00:00:00Z" } }]);
    expect((await flagMissedBookings(asked.db, NOW)).kept).toBe(0);
  });
});
