// "Customer pays later" (owner, 23 Dec 2026): the office allows one car to go home unpaid, no day limit, and the amount
// stays on "To collect" and in the daily alert until it is paid.
import { describe, it, expect, beforeAll, onTestFinished } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import type { AuditLog } from "@autodeck/core";
import { stageFixture as advanceJobStatus } from "./stage-fixture.js";
import { setPayLater } from "../../functions/job/setPayLater.js";
import { requestAdminApproval } from "../../functions/approval/requestAdminApproval.js";
import { recordManualPayment } from "../../functions/payment/recordManualPayment.js";
import { recordOfflineReceipt } from "../../functions/payment/recordOfflineReceipt.js";
import { sendMoneyToCollectAlert } from "../../lib/money-to-collect.js";
import { buildStaffAlerts } from "../../lib/notification-events.js";
import { ownerEmail } from "../../lib/roleResolver.js";

const db = getFirestore();
const S = "pl-studio";
let n = 0, T = "";
const admin = () => ({ uid: `adm-${T}`, token: { role: "admin", tenantId: T, studioId: null } });
const staff = () => ({ uid: `stf-${T}`, token: { role: "studio", tenantId: T, studioId: S } });
const allow = (jobId: string, on = true, auth: unknown = admin()) => setPayLater.run({ data: { jobId, allow: on, note: "Regular customer" }, auth } as never);
const deliver = (jobId: string) => advanceJobStatus.run({ data: { jobId, protectionWork: [] }, auth: staff() } as never);
const get = async (jobId: string) => (await db.collection("jobs").doc(jobId).get()).data()!;
const bills = async (jobId: string) => (await db.collection("invoices").where("jobId", "==", jobId).get()).docs.map((d) => d.data());

async function car(over: Record<string, unknown> = {}) {
  const id = `pl-${Date.now()}-${++n}`, now = new Date().toISOString();
  const pb = { vehicleCategory: "hatchback", basePrice: 50000, scopeAdjustment: 0, addOns: [], subtotal: 50000, membershipDiscount: 0, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0, taxRatePercent: 0, taxDescription: "", tax: 0, total: 50000, currency: "INR" };
  await db.collection("customers").doc(`c-${id}`).set({ id: `c-${id}`, tenantId: T, name: "Ravi", deletedAt: null });
  await db.collection("vehicles").doc(`v-${id}`).set({ id: `v-${id}`, tenantId: T, ownerId: `c-${id}`, registrationNumber: "GJ01AB1234", make: "Tata", model: "Nexon", deletedAt: null });
  await db.collection("services").doc(`s-${T}`).set({ id: `s-${T}`, tenantId: T, name: "Wash", active: true });
  await db.collection("jobs").doc(id).set({ id, tenantId: T, studioId: S, customerId: `c-${id}`, vehicleId: `v-${id}`, serviceId: `s-${T}`, bookingId: null, isWalkIn: true, bayId: "", status: "READY_FOR_DELIVERY", paymentStatus: "unpaid", priceBreakdown: pb, totalAmount: 50000, additionalWorkDelta: 0, statusHistory: [], scheduledAt: now, scheduledDate: now.slice(0, 10), estimatedEndAt: now, createdAt: now, updatedAt: now, sealedAt: null, ...over });
  return id;
}

beforeAll(async () => {
  T = `pl-tenant-${Date.now()}`;
  await db.collection("employees").doc(`adm-${T}`).set({ id: `adm-${T}`, tenantId: T, role: "admin", authUid: `adm-${T}`, active: true });
  await db.collection("employees").doc(`stf-${T}`).set({ id: `stf-${T}`, tenantId: T, role: "studio", studioId: S, authUid: `stf-${T}`, active: true });
});

describe("customer pays later", () => {
  it("an unpaid car goes home only after the office allows it, with a bill that says what is left to pay", async () => {
    const id = await car();
    await expect(deliver(id)).rejects.toThrow(/full payment/i);
    expect(await allow(id)).toMatchObject({ payLater: true, duePaise: 50000 });
    await deliver(id);
    expect(await get(id)).toMatchObject({ status: "DELIVERED", paymentStatus: "unpaid", payLater: { by: `adm-${T}`, note: "Regular customer" } });
    const [open] = await bills(id);
    expect(open).toMatchObject({ status: "issued", paymentId: null, total: 50000, leftToPayPaise: 50000 });
    await recordManualPayment.run({ data: { jobId: id, method: "cash" }, auth: staff() } as never);
    expect((await get(id))["paymentStatus"]).toBe("paid");
    const after = await bills(id);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ invoiceNumber: open!["invoiceNumber"] });
    expect(after[0]!["paymentId"]).toBeTruthy();
    const log = await db.collection("auditLog").where("entityId", "==", id).get();
    expect(log.docs.map((d) => d.data()["action"])).toContain("job.pay_later_allowed");
    expect(log.docs.map((d) => d.data()).find((d) => d["action"] === "job.status_advanced")!["after"]).toEqual({ status: "DELIVERED", toCollectPaise: 50000 });
  });

  it("only the admin can allow it, and it can be taken back before the car leaves", async () => {
    const id = await car();
    await expect(allow(id, true, staff())).rejects.toMatchObject({ code: "permission-denied" });
    await allow(id);
    await allow(id, false);
    expect((await get(id))["payLater"]).toBeUndefined();
    await expect(deliver(id)).rejects.toThrow(/full payment/i);
  });

  it.each([
    ["paid", { paymentStatus: "paid" }, /nothing left to pay/i],
    ["club wash", { totalAmount: 0, settlementKind: "membership_covered" }, /nothing left to pay/i],
    ["shared visit that is missing", { visitId: "x" }, /needs a check/i],
    ["cash being checked", { cashReconciliationId: "x" }, /being checked/i],
    ["already home", { status: "DELIVERED" }, /already gone home/i],
    ["cancelled", { status: "CANCELLED" }, /cancelled/i],
  ])("%s: refused", async (_n, over, msg) => {
    const id = await car(over);
    await expect(allow(id)).rejects.toThrow(msg);
    expect((await get(id))["payLater"]).toBeUndefined();
  });

  it("another business's admin cannot touch it", async () => {
    const id = await car();
    await expect(allow(id, true, { uid: "x", token: { role: "admin", tenantId: "other", studioId: null } })).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("the money can come in parts after the car has gone home", async () => {
    const id = await car();
    await allow(id); await deliver(id);
    const pay = (receivedPaise: number) => recordOfflineReceipt.run({ data: { jobId: id, receiptKey: `receipt-${id}-${receivedPaise}`, receivedPaise, method: "cash" }, auth: staff() } as never);
    expect(await pay(20000)).toMatchObject({ balanceDuePaise: 30000 });
    expect((await get(id))["paymentStatus"]).toBe("partial");
    expect(await pay(30000)).toMatchObject({ balanceDuePaise: 0 });
    expect((await get(id))["paymentStatus"]).toBe("paid");
    expect(await bills(id)).toHaveLength(1);
  });

  it("staff ask, the office hears at once, and saying yes answers them and tells the floor", async () => {
    const id = await car();
    const { requestId } = await requestAdminApproval.run({ data: { targetType: "job", targetId: id, reason: "Pay later: Tata Nexon, he pays on Friday" }, auth: staff() } as never) as { requestId: string };
    const asked = (await db.collection("auditLog").where("entityId", "==", requestId).get()).docs[0]!.data() as AuditLog;
    expect((await buildStaffAlerts(db, asked)).filter((a) => a.userId === `adm-${T}`)).toMatchObject([{ title: "Can this customer pay later?", body: "Tata Nexon, he pays on Friday", entityType: "Job", entityId: id }]);
    await allow(id);
    expect((await db.collection("adminApprovalRequests").doc(requestId).get()).data()).toMatchObject({ status: "approved", respondedBy: `adm-${T}` });
    const said = (await db.collection("auditLog").where("entityId", "==", id).where("action", "==", "job.pay_later_allowed").get()).docs[0]!.data() as AuditLog;
    expect(await buildStaffAlerts(db, said)).toMatchObject([{ userId: `stf-${T}`, title: "Pay later allowed", entityType: "Job", entityId: id }]);
  });

  it("a past service entered as unpaid is paid on the bill it already has", async () => {
    const id = await car({ status: "DELIVERED", pastService: { serviceDate: "2026-12-01", enteredAt: "x", enteredBy: "x", note: null } });
    await db.collection("invoices").doc(`inv_${id}`).set({ id: `inv_${id}`, tenantId: T, studioId: S, jobId: id, invoiceNumber: "INV-PAST", status: "issued", pastService: true, paymentId: null, total: 50000, customerId: `c-${id}` });
    await recordManualPayment.run({ data: { jobId: id, method: "cash" }, auth: admin() } as never);
    const [bill, ...more] = await bills(id);
    expect(more).toHaveLength(0);
    expect(bill).toMatchObject({ invoiceNumber: "INV-PAST", status: "issued" });
    expect(bill!["paymentId"]).toBeTruthy();
    expect((await get(id))["paymentStatus"]).toBe("paid");
  });
});

it("one alert a day to the office with the total and who has waited longest, and none once it is all paid", async () => {
  T = `pl-daily-${Date.now()}`;
  await db.collection("employees").doc(`adm-${T}`).set({ id: `adm-${T}`, tenantId: T, role: "admin", authUid: `adm-${T}`, active: true });
  // The owner's own account hears too. Removed after, so no other test finds an extra admin.
  const made = await getAuth().createUser({ email: ownerEmail() }).catch(() => null);
  if (made) onTestFinished(async () => { await getAuth().deleteUser(made.uid); });
  const now = Date.parse("2026-12-23T03:30:00.000Z");
  const old = await car({ status: "DELIVERED", sealedAt: "2026-12-11T10:00:00.000Z" });
  const part = await car({ status: "DELIVERED", paymentStatus: "partial", offlineSettlement: { appliedPaise: 20000, officeReturnDuePaise: 0, receiptCount: 1 }, sealedAt: "2026-12-22T10:00:00.000Z" });
  await car({ status: "DELIVERED", paymentStatus: "paid" });
  await car(); // still in the studio
  const mine = async () => (await db.collection("notifications").where("tenantId", "==", T).where("userId", "==", `adm-${T}`).get()).docs.map((d) => d.data());
  await sendMoneyToCollectAlert(db, now);
  await sendMoneyToCollectAlert(db, now + 3600_000);
  expect(await mine()).toMatchObject([{ type: "money_to_collect_staff", title: "₹800 to collect", body: "2 cars went home without paying. Longest waiting: Ravi, 12 days.", readAt: null }]);
  await sendMoneyToCollectAlert(db, now + 86_400_000);
  expect(await mine()).toHaveLength(2);
  await Promise.all([old, part].map((id) => db.collection("jobs").doc(id).update({ paymentStatus: "paid" })));
  await sendMoneyToCollectAlert(db, now + 2 * 86_400_000);
  expect(await mine()).toHaveLength(2);
});
