/**
 * TEST. Account deletion erases the right person's data, including a walk-in whose counter record
 * was later linked to their own sign-in (record id is not the sign-in id). Bills and warranties stay,
 * without the name. Real Firestore emulator; Storage and Auth are small in-memory stand-ins.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { processDueAccountDeletions } from "../../lib/account-deletions.js";
import { ANONYMISED_NAME } from "../../lib/purge-customer.js";
import { visitReturnHash } from "../../lib/visit-service-return-state.js";
import { requestAccountDeletion } from "../../functions/auth/requestAccountDeletion.js";
import { cancelAccountDeletion } from "../../functions/auth/cancelAccountDeletion.js";

const db = getFirestore();
const T = "del-tenant", NOW = "2026-12-20T00:00:00.000Z";
let files: Set<string>, deletedUsers: string[], failFile: string | null;
const bucket = {
  getFiles: async ({ prefix }: { prefix: string }) => [[...files].filter((n) => n.startsWith(prefix)).map((name) => ({
    name, delete: async () => { if (name === failFile) throw new Error("storage is down"); files.delete(name); },
  }))] as [Array<{ name: string; delete: () => Promise<void> }>],
};
const auth = { deleteUser: async (uid: string) => { deletedUsers.push(uid); } };
const run = () => processDueAccountDeletions({ db, auth, bucket }, NOW);
const set = (col: string, id: string, data: Record<string, unknown>) => db.collection(col).doc(id).set({ tenantId: T, ...data });
const get = async (col: string, id: string) => (await db.collection(col).doc(id).get()).data();
const due = (uid: string, customerId: string) => set("accountDeletionRequests", uid, { id: uid, customerId, status: "REQUESTED", purgeAfter: "2026-12-19T00:00:00.000Z" });

const COLS = ["accountDeletionRequests", "customers", "notifications", "pushTokens", "papers", "customerMessages", "vehicles", "carListings", "carLeads", "reviews", "pickupRequests", "invoices", "visitCancellationChargeInvoices", "warranties", "auditLog", "staffAlerts", "jobs"];

beforeEach(async () => {
  for (const c of COLS) await db.recursiveDelete(db.collection(c));
  deletedUsers = []; failFile = null;
  files = new Set([`${T}/vehicles/car1/cover.a.jpg`, `${T}/vehicles/car1/rc.a.jpg`, `${T}/vehicles/car1/paper-p1.jpg`, `${T}/vehicles/sold/paper-p2.jpg`, `${T}/vehicles/sold/cover.new.jpg`,
    `${T}/customers/walkin1/licence.a.jpg`, `${T}/listings/l1.jpg`, `${T}/invoices/i1/bill.pdf`, `${T}/vehicles/other/cover.jpg`]);
  await set("customers", "walkin1", { id: "walkin1", authUid: "uid1", name: "Asha", phone: "+910000000001", email: "asha@example.test", licensePhotoUrl: `${T}/customers/walkin1/licence.a.jpg`, deletedAt: null });
  await set("customers", "other", { id: "other", authUid: "other", name: "Ravi", phone: "+910000000002", deletedAt: null });
  await set("notifications", "n1", { userId: "walkin1" });
  await set("notifications", "n2", { userId: "other" });
  await db.collection("notifications").doc("n3").set({ tenantId: "another-studio", userId: "walkin1" });
  await db.collection("pushTokens").doc("uid1").set({ tokens: ["x"] });
  await set("papers", "p1", { id: "p1", customerId: "walkin1", vehicleId: "car1", reference: "RC-1" });
  await set("papers", "p2", { id: "p2", customerId: "uid1", vehicleId: "sold", reference: "RC-2" });
  await set("customerMessages", "m1", { customerId: "walkin1", text: "call me" });
  await set("vehicles", "car1", { ownerId: "walkin1", photoUrl: "u", registrationNumber: "GJ01AA0001" });
  await set("vehicles", "sold", { ownerId: "other", photoUrl: "u", registrationNumber: "GJ01AA0002" });
  await set("carListings", "l1", { sellerId: "walkin1", sellerName: "Asha", sellerPhone: "+910000000001", registrationNumber: "GJ01AA0001", description: "d", adminNotes: null, photoPaths: [`${T}/listings/l1.jpg`], status: "live" });
  await set("carLeads", "lead1", { buyerId: "uid1", buyerName: "Asha", buyerPhone: "+910000000001", note: "n", status: "new" });
  await set("reviews", "r1", { customerId: "walkin1", rating: 5, comment: "Asha here" });
  await set("pickupRequests", "b1", { customerId: "walkin1", address: "12 Example Road", note: "gate 2", feePaise: 20000 });
  await set("invoices", "i1", { customerId: "walkin1", total: 5000, customerSnapshot: { name: "Asha" } });
  const sealed = { id: "ci1", tenantId: T, customerId: "walkin1", totalPaise: 900, customerSnapshot: { name: "Asha" } };
  await db.collection("visitCancellationChargeInvoices").doc("ci1").set({ ...sealed, snapshotHash: visitReturnHash(sealed) });
  await set("warranties", "w1", { customerId: "walkin1" });
  await set("auditLog", "a1", { performedBy: "uid1", performedByName: "Asha", entityId: "b1", action: "booking.created", before: null, after: { status: "PENDING" } });
  await set("auditLog", "a2", { performedBy: "admin", performedByName: "Office", entityId: "walkin1", action: "customer.updated", targetLabel: "Asha", before: { phone: "+910000000009" }, after: { name: "Asha", tier: "gold" } });
});

describe("account deletion", () => {
  it("erases a linked walk-in's data even when the old request saved only the sign-in id", async () => {
    await due("uid1", "uid1");
    expect(await run()).toEqual({ completed: 1, failed: 0 });
    expect(await get("customers", "walkin1")).toMatchObject({ name: ANONYMISED_NAME, phone: "", email: null, licensePhotoUrl: null, anonymisedAt: NOW });
    for (const [c, id] of [["notifications", "n1"], ["pushTokens", "uid1"], ["papers", "p1"], ["papers", "p2"], ["customerMessages", "m1"]] as const) expect(await get(c, id), `${c}/${id}`).toBeUndefined();
    expect(await get("carListings", "l1")).toMatchObject({ sellerName: null, sellerPhone: null, registrationNumber: null, photoPaths: [], status: "expired" });
    expect(await get("carLeads", "lead1")).toMatchObject({ buyerName: ANONYMISED_NAME, buyerPhone: null, note: null });
    expect(await get("reviews", "r1")).toMatchObject({ rating: 5, comment: "" });
    expect(await get("pickupRequests", "b1")).toMatchObject({ address: "", note: "", feePaise: 20000 });
    expect(await get("auditLog", "a1")).toMatchObject({ performedByName: ANONYMISED_NAME, action: "booking.created", after: { status: "PENDING" } });
    expect(await get("auditLog", "a2")).toMatchObject({ performedByName: "Office", targetLabel: ANONYMISED_NAME, before: { phone: ANONYMISED_NAME }, after: { name: ANONYMISED_NAME, tier: "gold" } });
    expect(deletedUsers).toEqual(["uid1"]);
    expect([...files].sort()).toEqual([`${T}/invoices/i1/bill.pdf`, `${T}/vehicles/other/cover.jpg`, `${T}/vehicles/sold/cover.new.jpg`]);
    expect(await get("accountDeletionRequests", "uid1")).toMatchObject({ status: "COMPLETED", customerId: "walkin1" });
  });
  it("keeps bills and warranties, without the name, and leaves other people alone", async () => {
    await due("uid1", "walkin1");
    await run();
    expect(await get("invoices", "i1")).toMatchObject({ total: 5000, customerSnapshot: { name: ANONYMISED_NAME } });
    const sealed = (await get("visitCancellationChargeInvoices", "ci1"))!;
    expect(sealed["customerSnapshot"]).toEqual({ name: ANONYMISED_NAME });
    expect(sealed["snapshotHash"]).toBe(visitReturnHash({ ...sealed, snapshotHash: undefined }));
    expect(await get("warranties", "w1")).toBeDefined();
    expect(await get("vehicles", "car1")).toMatchObject({ registrationNumber: "GJ01AA0001", photoUrl: null, deletedAt: expect.any(String) });
    expect(await get("vehicles", "sold")).toMatchObject({ photoUrl: "u" });
    expect(await get("customers", "other")).toMatchObject({ name: "Ravi" });
    expect(await get("notifications", "n2")).toBeDefined();
    expect(await get("notifications", "n3")).toBeDefined();
  });
  it("a failure is never marked complete: it raises one alert and finishes on the next run", async () => {
    await due("uid1", "walkin1");
    failFile = `${T}/customers/walkin1/licence.a.jpg`;
    expect(await run()).toEqual({ completed: 0, failed: 1 });
    expect(await get("accountDeletionRequests", "uid1")).toMatchObject({ status: "REQUESTED", lastError: "storage is down" });
    expect(await get("staffAlerts", "account_deletion_failed_uid1")).toMatchObject({ kind: "account_deletion_failed", tenantId: T });
    expect(deletedUsers).toEqual([]);
    failFile = null;
    expect(await run()).toEqual({ completed: 1, failed: 0 });
    expect(await get("customers", "walkin1")).toMatchObject({ name: ANONYMISED_NAME });
  });
  it("an account with no customer record is reported, not silently completed", async () => {
    await due("ghost", "ghost");
    expect(await run()).toEqual({ completed: 0, failed: 1 });
    expect(await get("accountDeletionRequests", "ghost")).toMatchObject({ status: "REQUESTED" });
  });
  it("does not touch a request that is not due or was cancelled", async () => {
    await set("accountDeletionRequests", "uid1", { customerId: "walkin1", status: "REQUESTED", purgeAfter: "2027-01-01T00:00:00.000Z" });
    await set("accountDeletionRequests", "other", { customerId: "other", status: "CANCELLED", purgeAfter: "2026-12-01T00:00:00.000Z" });
    expect(await run()).toEqual({ completed: 0, failed: 0 });
    expect(await get("customers", "walkin1")).toMatchObject({ name: "Asha" });
  });
  it("a new request points at the real record, and someone who cancelled can ask again", async () => {
    const call = (fn: unknown) => (fn as { run: (r: unknown) => Promise<{ status: string }> }).run({ data: {}, auth: { uid: "uid1", token: { role: "customer", tenantId: T, studioId: null } }, rawRequest: {} });
    await call(requestAccountDeletion);
    expect(await get("accountDeletionRequests", "uid1")).toMatchObject({ status: "REQUESTED", customerId: "walkin1", authUid: "uid1" });
    await call(cancelAccountDeletion);
    expect(await get("accountDeletionRequests", "uid1")).toMatchObject({ status: "CANCELLED" });
    await call(requestAccountDeletion);
    expect(await get("accountDeletionRequests", "uid1")).toMatchObject({ status: "REQUESTED" });
  });
  // Owner rule, 24 Dec 2026: deletion waits until the bill is paid.
  const owes = (id: string, customerId: string, over: Record<string, unknown> = {}) => set("jobs", id, { id, customerId, status: "DELIVERED", paymentStatus: "partial", totalAmount: 90000, offlineSettlement: { appliedPaise: 20000 }, ...over });
  const ask = () => (requestAccountDeletion as unknown as { run: (r: unknown) => Promise<{ status: string }> }).run({ data: {}, auth: { uid: "uid1", token: { role: "customer", tenantId: T, studioId: null } }, rawRequest: {} });
  it("refuses a request while money is owed, says how much, and accepts it once paid", async () => {
    await owes("j1", "walkin1");
    await owes("j2", "other", { totalAmount: 500000 });
    await expect(ask()).rejects.toMatchObject({ code: "failed-precondition", message: expect.stringContaining("₹700 to pay"), details: { reason: "MONEY_OWED", duePaise: 70000 } });
    expect(await get("accountDeletionRequests", "uid1")).toBeUndefined();
    await owes("j1", "walkin1", { paymentStatus: "paid" });
    await owes("j3", "uid1", { status: "CANCELLED", paymentStatus: "unpaid" });
    expect(await ask()).toEqual({ status: "REQUESTED" });
  });
  it("keeps an older request waiting while money is owed, without an alert, then finishes it once paid", async () => {
    await due("uid1", "walkin1");
    await owes("j1", "uid1");
    expect(await run()).toEqual({ completed: 0, failed: 0 });
    expect(await get("customers", "walkin1")).toMatchObject({ name: "Asha" });
    expect(await get("accountDeletionRequests", "uid1")).toMatchObject({ status: "REQUESTED", waitingForPayment: true });
    expect(await get("staffAlerts", "account_deletion_failed_uid1")).toBeUndefined();
    await owes("j1", "uid1", { paymentStatus: "paid" });
    expect(await run()).toEqual({ completed: 1, failed: 0 });
    expect(await get("accountDeletionRequests", "uid1")).toMatchObject({ status: "COMPLETED", waitingForPayment: false });
  });
});
