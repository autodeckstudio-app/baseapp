// The office drops one of several joined bookings in one step (owner, 25 Dec 2026), and clears a "check by hand" notice.
import { beforeEach, expect, it, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { adminCancelBooking } from "../../functions/booking/adminCancelBooking";
import { clearStaffAlert } from "../../functions/office/clearStaffAlert";
import { getStaffVisitBill } from "../../functions/visit/getVisitBill";

const link = vi.hoisted(() => ({ closed: [] as string[] }));
vi.mock("../../lib/razorpay-provider.js", () => ({ getPaymentProvider: () => ({ cancelPaymentLink: async (id: string) => { link.closed.push(id); return { outcome: "cancelled" }; } }) }));

const db = getFirestore();
let n = 0, t = "";
const auth = (role = "admin") => ({ uid: "office", token: { role, tenantId: t, studioId: role === "admin" ? null : `s-${t}` } });
const id = (x: string) => `${x}-${t}`;
const cancel = (which: string, extra: Record<string, unknown> = {}, role = "admin") => adminCancelBooking.run({ auth: auth(role), data: { bookingId: id(`b_${which}`), reason: "Cancelled by the office", feeAction: "waive", ...extra } } as never) as Promise<Record<string, unknown>>;
const read = async (c: string, d: string) => (await db.collection(c).doc(d).get()).data();

beforeEach(async () => {
  t = `jc${Date.now()}${n++}`; link.closed.length = 0;
  const own = { tenantId: t, studioId: id("s"), customerId: id("c"), vehicleId: id("v") };
  await db.collection("customers").doc(own.customerId).set({ id: own.customerId, tenantId: t, authUid: null, deletedAt: null });
  await db.collection("vehicles").doc(own.vehicleId).set({ id: own.vehicleId, tenantId: t, ownerId: own.customerId, deletedAt: null });
  await db.collection("carVisits").doc(id("visit")).set({ id: id("visit"), ...own, jobIds: [id("one"), id("two")], transportJobId: null, revision: 1, createdAt: "a", createdBy: "u", updatedAt: "a", updatedBy: "u" });
  for (const x of ["one", "two"]) {
    const total = x === "one" ? 0 : 120000;
    await db.collection("bookings").doc(id(`b_${x}`)).set({ id: id(`b_${x}`), ...own, serviceId: "svc", visitId: id("visit"), status: "CONFIRMED", totalAmount: total, paymentStatus: "unpaid", scheduledAt: new Date(Date.now() + 3600_000).toISOString(), cancelCategories: ["washing"], ...(x === "one" ? { priceOnRequest: true, quoteStatus: "requested" } : {}) });
    await db.collection("jobs").doc(id(x)).set({ id: id(x), ...own, serviceId: "svc", visitId: id("visit"), bookingId: id(`b_${x}`), status: "PENDING_VEHICLE", statusHistory: [], paymentStatus: "unpaid", updatedAt: "a", scheduledDate: "2099-01-01", additionalWorkDelta: 0, totalAmount: total, priceBreakdown: { total, basePrice: total, scopeAdjustment: 0, tax: 0, taxRatePercent: 0, taxDescription: "No tax", membershipDiscount: 0, membershipDiscountPercent: null, addOns: [], currency: "INR", pickupFee: 0, dropFee: 0 }, lines: [{ serviceId: "svc", name: x }] });
  }
});

it("a joined price request is cancelled in one step, the other booking goes on and its bill works again", async () => {
  const bill = () => getStaffVisitBill.run({ auth: auth(), data: { visitId: id("visit") } } as never) as Promise<Record<string, unknown>>;
  await expect(bill()).rejects.toBeDefined(); // no bill while one part has no price
  const other = await read("jobs", id("two"));
  expect(await cancel("one", { preview: true })).toMatchObject({ preview: true, paidPaise: 0, feePaise: 0, refundPaise: 0 });
  expect((await read("bookings", id("b_one")))!["status"]).toBe("CONFIRMED");
  expect(await cancel("one")).toMatchObject({ success: true, feePaise: 0 });
  expect(await read("bookings", id("b_one"))).toMatchObject({ status: "CANCELLED", cancelledBy: "admin", cancellationFeePaise: 0 });
  expect((await read("jobs", id("one")))!["status"]).toBe("CANCELLED");
  expect(await read("jobs", id("two"))).toEqual(other);
  expect((await read("carVisits", id("visit")))!["revision"]).toBe(2);
  expect(await bill()).toMatchObject({ totalPaise: 120000 });
  expect(await cancel("one")).toMatchObject({ alreadyCancelled: true });
  expect((await db.collection("auditLog").where("entityId", "==", id("b_one")).get()).docs.map((d) => d.data()["action"])).toEqual(["booking.cancelled"]);
});

it("an open payment link is closed first, and the last booking of the visit can go too", async () => {
  await db.collection("payments").doc(id("p")).set({ id: id("p"), tenantId: t, studioId: id("s"), jobId: id("two"), bookingId: id("b_two"), method: "razorpay_payment_link", status: "pending", razorpayPaymentLinkId: "plink_x", amount: 120000, updatedAt: "2020-01-01T00:00:00.000Z" });
  await cancel("two");
  expect(link.closed).toEqual(["plink_x"]);
  expect((await read("payments", id("p")))!["status"]).toBe("cancelled");
  expect(await cancel("one")).toMatchObject({ success: true });
});

it.each([
  ["a payment", async () => { await db.collection("payments").doc(id("p")).set({ id: id("p"), tenantId: t, jobId: id("one"), bookingId: id("b_one"), method: "cash", status: "completed", amount: 5000 }); }, "Money is recorded"],
  ["a part payment on the job", async () => { await db.collection("jobs").doc(id("one")).update({ paymentStatus: "partial" }); }, "Money is recorded"],
  ["work that started", async () => { await db.collection("jobs").doc(id("one")).update({ status: "IN_PROGRESS" }); }, "Work has already started"],
  ["a handover under way", async () => { await db.collection("carVisits").doc(id("visit")).update({ activeHandoverId: "h" }); }, "handed over"],
  ["the visit's pickup", async () => { await db.collection("carVisits").doc(id("visit")).update({ transportJobId: id("one") }); }, "Pickup or drop"],
  ["an open payment for the whole visit", async () => { await db.collection("visitProviderHeads").doc(id("visit")).set({ visitId: id("visit"), tenantId: t, status: "creating" }); }, "whole visit is open"],
])("%s stops it and nothing changes", async (_name, arrange, words) => {
  await arrange();
  const before = [await read("bookings", id("b_one")), await read("jobs", id("one")), await read("carVisits", id("visit"))];
  await expect(cancel("one")).rejects.toThrow(words);
  expect([await read("bookings", id("b_one")), await read("jobs", id("one")), await read("carVisits", id("visit"))]).toEqual(before);
});

it("only the admin, and never another tenant's", async () => {
  await expect(cancel("one", {}, "studio")).rejects.toMatchObject({ code: "permission-denied" });
  const mine = t; t = "someone-else";
  await expect(adminCancelBooking.run({ auth: auth(), data: { bookingId: `b_one-${mine}`, reason: "Cancelled by the office", feeAction: "waive" } } as never)).rejects.toBeDefined();
});

it("a notice is cleared once it was looked at, and the audit log keeps it", async () => {
  const alertId = id("waiting_cancel");
  const clear = (role = "admin", tenantId = t) => clearStaffAlert.run({ auth: { uid: "office", token: { role, tenantId, studioId: null } }, data: { alertId } } as never);
  await db.collection("staffAlerts").doc(alertId).set({ id: alertId, tenantId: t, studioId: id("s"), kind: "combined_cancel_payment_check", paymentId: "p", createdAt: "a" });
  await expect(clear("studio")).rejects.toMatchObject({ code: "permission-denied" });
  await expect(clear("admin", "other")).rejects.toBeDefined();
  expect(await clear()).toEqual({ ok: true });
  expect(await clear()).toEqual({ ok: true });
  expect(await read("staffAlerts", alertId)).toBeUndefined();
  const log = (await db.collection("auditLog").where("entityId", "==", alertId).get()).docs.map((d) => d.data());
  expect(log).toHaveLength(1); expect(log[0]).toMatchObject({ action: "staffAlert.cleared", before: { kind: "combined_cancel_payment_check" } });
});
