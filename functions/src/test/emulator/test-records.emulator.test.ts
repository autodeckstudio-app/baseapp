// The owner takes test customers and visits out, and can bring them back. Nothing of anyone else may move.
import { beforeAll, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getCustomerRecords, removeTestRecords, restoreTestRecords } from "../../functions/office/test-records.js";
import { getWaitingRecords } from "../../functions/office/getWaitingRecords.js";
import { purgeCustomerData } from "../../lib/purge-customer.js";
import type { CustomerRecord, Removal, RemovalPlan, WaitingRecord } from "../../schemas/test-data.js";

const db = getFirestore();
beforeAll(() => { if (!process.env["FIRESTORE_EMULATOR_HOST"] || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw new Error("demo emulator required"); });

let n = 0;
const call = <T>(fn: unknown, tenantId: string, data: unknown = {}, role = "admin", uid = "owner") =>
  (fn as { run: (r: never) => Promise<T> }).run({ data, auth: { uid, token: { role, tenantId, studioId: null } }, rawRequest: { headers: {}, ip: `10.9.${n++ % 250}.1` } } as never);
const base = { customerIds: [], bookingIds: [], walkinIds: [] };
const at = "2026-12-20T05:00:00.000Z";

async function world() {
  const t = `tr-${Date.now()}-${n++}`, id = (x: string) => `${t}-${x}`;
  const put = (path: string, d: object) => db.doc(path).set({ tenantId: t, ...d });
  await getAuth().createUser({ uid: id("asha"), email: `${id("asha")}@example.com` });
  await getAuth().importUsers([{ uid: id("bir"), email: `${id("bir")}@example.com`, providerData: [{ uid: id("bir"), providerId: "google.com", email: `${id("bir")}@example.com` }] }]);
  const person = (x: string, d: object = {}) => put(`customers/${id(x)}`, { id: id(x), name: x, phone: "", email: "", authUid: "", createdAt: at, ...d });
  const visit = async (x: string, who: string, d: object = {}) => {
    await put(`bookings/${id(x)}`, { id: id(x), customerId: id(who), vehicleId: id(`${who}-car`), serviceId: id("wash"), scheduledDate: "2026-12-20", status: "COMPLETED" });
    await put(`jobs/${id(`${x}-job`)}`, { id: id(`${x}-job`), customerId: id(who), bookingId: id(x), vehicleId: id(`${who}-car`), scheduledDate: "2026-12-20", status: "DELIVERED", lines: [{ name: "Wash" }] });
    await put(`payments/${id(`${x}-pay`)}`, { customerId: id(who), bookingId: id(x), jobId: id(`${x}-job`), amount: 50000, status: "completed", razorpayPaymentId: null, ...d });
    await put(`invoices/${id(`${x}-bill`)}`, { customerId: id(who), bookingId: id(x), jobId: id(`${x}-job`) });
  };
  await Promise.all([
    person("test"), person("asha", { authUid: id("asha") }), person("bir", { authUid: id("bir") }), put(`services/${id("wash")}`, { name: "Wash" }),
    put(`vehicles/${id("test-car")}`, { ownerId: id("test"), make: "Kia", model: "Seltos", registrationNumber: "GJ01AA0001" }),
    put(`vehicles/${id("test-car")}/protections/p`, { status: "verified" }),
    put(`vehicles/${id("asha-car")}`, { ownerId: id("asha"), make: "Tata", model: "Punch", registrationNumber: "GJ01AA0002" }),
    visit("b1", "test", { razorpayPaymentId: "pay_x" }), visit("b2", "asha"), visit("b3", "asha"),
    put(`notifications/${id("n")}`, { userId: id("test") }), put(`auditLog/${id("log")}`, { entityId: id("b1") }),
    put(`paymentRefunds/${id("r")}`, { paymentId: id("b1-pay") }),
    // A gift bought by a real customer, used on the test visit: it is the buyer's.
    put(`gifts/${id("g")}`, { buyerId: id("asha"), bookingId: id("b1") }),
    db.doc(`bookings/${id("other")}`).set({ tenantId: `${t}-other`, customerId: id("test") }),
  ]);
  return { t, id, there: async (path: string) => (await db.doc(path).get()).exists };
}

it("lists everyone with their visits and says who is on the app", async () => {
  const { t, id } = await world();
  const { customers } = await call<{ customers: CustomerRecord[] }>(getCustomerRecords, t);
  expect(customers).toHaveLength(3);
  // Asha has a login that nobody has signed in with, so Asha is a walk-in. Bir signed in with Google.
  expect(customers.map((c) => [c.name, c.onApp, c.visits.length]).sort()).toEqual([["asha", false, 2], ["bir", true, 0], ["test", false, 1]]);
  expect(customers.find((c) => c.name === "test")).toMatchObject({ cars: ["Kia Seltos, GJ01AA0001"], paidPaise: 50000, onlinePaise: 50000, bills: 1, visits: [{ id: id("b1"), kind: "booking", what: "Wash", status: "DELIVERED", bills: 1 }] });
  await expect(call(getCustomerRecords, t, {}, "studio")).rejects.toThrow();
  await expect(call(removeTestRecords, t, { ...base, customerIds: [id("test")] }, "studio")).rejects.toThrow();
});

it("shows first, removes exactly that, and brings it back", async () => {
  const { t, id, there } = await world(), pick = { ...base, customerIds: [id("test")] };
  const plan = await call<RemovalPlan>(removeTestRecords, t, pick);
  expect(plan).toMatchObject({ onlinePaise: 50000, counterPaise: 0, stops: [], removalId: null });
  expect(Object.fromEntries(plan.counts.map((c) => [c.what, c.n]))).toEqual({ Customers: 1, Cars: 2, Bookings: 1, "Job cards": 1, Payments: 1, Bills: 1, Alerts: 1, Refunds: 1 });
  expect(await there(`customers/${id("test")}`)).toBe(true);

  await db.doc(`jobs/${id("b1-job")}`).update({ status: "READY" });
  await expect(call(removeTestRecords, t, { ...pick, key: plan.key })).rejects.toThrow("Something changed");
  const again = await call<RemovalPlan>(removeTestRecords, t, pick);
  const done = await call<RemovalPlan>(removeTestRecords, t, { ...pick, key: again.key });
  for (const p of [`customers/${id("test")}`, `vehicles/${id("test-car")}`, `vehicles/${id("test-car")}/protections/p`, `bookings/${id("b1")}`, `jobs/${id("b1-job")}`, `payments/${id("b1-pay")}`, `notifications/${id("n")}`]) expect(await there(p), p).toBe(false);
  for (const p of [`customers/${id("asha")}`, `bookings/${id("b2")}`, `gifts/${id("g")}`, `auditLog/${id("log")}`, `bookings/${id("other")}`, `services/${id("wash")}`]) expect(await there(p), p).toBe(true);

  const { removals } = await call<{ removals: Removal[] }>(getCustomerRecords, t);
  expect(removals).toMatchObject([{ id: done.removalId, names: ["test"], records: 9, state: "removed" }]);
  await expect(call(restoreTestRecords, `${t}-other`, { removalId: done.removalId })).rejects.toThrow("Nothing to bring back");
  expect(await call(restoreTestRecords, t, { removalId: done.removalId })).toEqual({ restored: 8 });
  expect((await db.doc(`jobs/${id("b1-job")}`).get()).data()).toMatchObject({ status: "READY", bookingId: id("b1") });
  expect(await there(`vehicles/${id("test-car")}/protections/p`)).toBe(true);
  expect(await there(`notifications/${id("n")}`)).toBe(false);
});

it("takes one test visit from a real customer and leaves the rest", async () => {
  const { t, id, there } = await world(), pick = { ...base, bookingIds: [id("b2")] };
  const plan = await call<RemovalPlan>(removeTestRecords, t, pick);
  expect(plan.counts.map((c) => c.what).sort()).toEqual(["Bills", "Bookings", "Job cards", "Payments"]);
  await call(removeTestRecords, t, { ...pick, key: plan.key });
  expect(await there(`bookings/${id("b2")}`)).toBe(false);
  for (const p of [`customers/${id("asha")}`, `vehicles/${id("asha-car")}`, `bookings/${id("b3")}`, `payments/${id("b3-pay")}`]) expect(await there(p), p).toBe(true);
});

it("shows the same people and cars as every other list, and someone who left only while a visit is still here", async () => {
  const { t, id } = await world();
  await Promise.all([db.doc(`vehicles/${id("asha-car")}`).update({ deletedAt: at }), db.doc(`customers/${id("asha")}`).update({ deletedAt: at }), db.doc(`customers/${id("bir")}`).update({ deletedAt: at })]);
  const { customers } = await call<{ customers: CustomerRecord[] }>(getCustomerRecords, t);
  expect(customers.map((c) => [c.name, c.deleted, c.cars.length]).sort()).toEqual([["asha", true, 0], ["test", false, 1]]);
});

it("takes one car for sale and the people who asked about it, and brings them back", async () => {
  const { t, id, there } = await world(), pick = { ...base, listingIds: [id("sale")] };
  await db.doc(`carListings/${id("sale")}`).set({ tenantId: t, sellerId: id("asha"), make: "Tata", model: "Punch", status: "live" });
  await db.doc(`carLeads/${id("lead")}`).set({ tenantId: t, buyerId: id("bir"), listingId: id("sale") });
  await expect(call(removeTestRecords, `${t}-other`, pick)).resolves.toMatchObject({ stops: [expect.stringContaining("no longer in the list")] });
  const plan = await call<RemovalPlan>(removeTestRecords, t, pick);
  expect(plan).toMatchObject({ records: 2, stops: [] });
  const done = await call<RemovalPlan>(removeTestRecords, t, { ...pick, key: plan.key });
  expect([await there(`carListings/${id("sale")}`), await there(`carLeads/${id("lead")}`), await there(`customers/${id("asha")}`)]).toEqual([false, false, true]);
  expect((await call<{ removals: Removal[] }>(getCustomerRecords, t)).removals).toMatchObject([{ names: ["Tata Punch for sale"] }]);
  expect(await call(restoreTestRecords, t, { removalId: done.removalId })).toEqual({ restored: 2 });
});

it("lists what waits by name, clears the chosen ones in one go, and an account that leaves takes the copies along", async () => {
  const { t, id, there } = await world(), put = (path: string, d: object) => db.doc(path).set({ tenantId: t, createdAt: at, ...d });
  await Promise.all([
    put(`carListings/${id("over")}`, { sellerId: null, year: 2020, make: "Honda", model: "City", status: "live", expiresAt: "2026-01-01T00:00:00Z" }), put(`carListings/${id("on")}`, { make: "Honda", model: "Amaze", status: "live", expiresAt: null }),
    put(`carLeads/${id("l1")}`, { buyerId: id("bir"), buyerName: "Bir", listingId: id("over"), kind: "interest", status: "new" }), put(`carLeads/${id("l2")}`, { buyerId: id("bir"), buyerName: "Bir", listingId: "gone", kind: "interest", status: "new" }),
    put(`papers/${id("p1")}`, { id: id("p1"), customerId: id("asha"), vehicleId: id("asha-car"), kind: "PUC", status: "PENDING" }), put(`papers/${id("p2")}`, { id: id("p2"), customerId: id("asha"), vehicleId: "gone", kind: "OTHER", status: "PENDING" }),
    db.doc(`paperLocks/${id("lock")}`).set({ paperId: id("p2"), kind: "number" }),
    put(`vehicles/${id("asha-car")}/protections/f`, { customerId: id("asha"), kind: "ppf", status: "unverified" }), put(`vehicles/${id("asha-car")}/protections/w`, { kind: "ceramic", status: "verified" }),
  ]);
  const { items } = await call<{ items: WaitingRecord[] }>(getWaitingRecords, t);
  expect(items.map((x) => [x.kind, x.title, x.sub, x.gone]).sort()).toEqual([
    ["film", "PPF", "Tata Punch, GJ01AA0002", false], ["lead", "Bir", "Its car was removed", true], ["lead", "Bir", "Wants 2020 Honda City", false],
    ["listing", "2020 Honda City", "For sale, time over", false], ["paper", "Other paper", "Its car was removed", true], ["paper", "PUC", "Tata Punch, GJ01AA0002", false],
  ]);
  await expect(call(getWaitingRecords, t, {}, "studio")).rejects.toThrow();
  expect((await call<{ items: WaitingRecord[] }>(getWaitingRecords, `${t}-other`)).items).toEqual([]);

  const film = (f: string) => ({ vehicleId: id("asha-car"), id: f });
  expect((await call<RemovalPlan>(removeTestRecords, t, { ...base, films: [film("w")] })).stops[0]).toContain("already checked");
  expect((await call<RemovalPlan>(removeTestRecords, `${t}-other`, { ...base, paperIds: [id("p2")] })).stops[0]).toContain("already gone");
  const pick = { ...base, listingIds: [id("over")], leadIds: [id("l1"), id("l2")], paperIds: [id("p2")], films: [film("f")] };
  const plan = await call<RemovalPlan>(removeTestRecords, t, pick);
  expect(plan).toMatchObject({ records: 5, stops: [] });
  const done = await call<RemovalPlan>(removeTestRecords, t, { ...pick, key: plan.key });
  const gone = [`carListings/${id("over")}`, `carLeads/${id("l1")}`, `carLeads/${id("l2")}`, `papers/${id("p2")}`, `vehicles/${id("asha-car")}/protections/f`];
  for (const p of [...gone, `paperLocks/${id("lock")}`]) expect(await there(p), p).toBe(false);
  for (const p of [`carListings/${id("on")}`, `papers/${id("p1")}`, `vehicles/${id("asha-car")}/protections/w`, `vehicles/${id("asha-car")}`, `customers/${id("asha")}`]) expect(await there(p), p).toBe(true);
  expect((await call<{ removals: Removal[] }>(getCustomerRecords, t)).removals[0]!.names).toEqual(["Honda City for sale", "2 buyers", "1 paper", "1 film or coating"]);

  const asked: string[] = [], bucket = { getFiles: async ({ prefix }: { prefix: string }): Promise<[[]]> => { asked.push(prefix); return [[]]; } };
  await purgeCustomerData(db, bucket, { tenantId: t, customerId: id("asha"), authUid: id("asha") }, at);
  expect(asked).toContain(`${t}/vehicles/gone/paper-${id("p2")}.`);
  // Asha's paper and film stay away for good; the rest can still come back.
  expect(await call(restoreTestRecords, t, { removalId: done.removalId })).toEqual({ restored: 3 });
  expect(await there(`papers/${id("p2")}`)).toBe(false);
});

it("stops for the team, for a shared bill and for a refund on its way", async () => {
  const { t, id, there } = await world(), pick = { ...base, customerIds: [id("asha")] };
  const why = async (p: object = pick) => (await call<RemovalPlan>(removeTestRecords, t, p)).stops.join(" ");
  expect(await why()).toBe("");
  await db.doc(`employees/${id("e")}`).set({ tenantId: t, authUid: id("asha") });
  expect(await why()).toContain("team or office app");
  await db.doc(`refundRequests/${id("rr")}`).set({ tenantId: t, paymentId: id("b1-pay"), status: "submitted" });
  expect(await why({ ...base, bookingIds: [id("b1")] })).toContain("refund");
  await db.doc(`visitIntakes/${id("v")}`).set({ tenantId: t, customerId: id("test") });
  expect(await why({ ...base, customerIds: [id("test")] })).toContain("one bill");
  await expect(call(removeTestRecords, t, { ...pick, key: "x" })).rejects.toThrow();
  expect(await there(`customers/${id("asha")}`)).toBe(true);
  expect(await why({ ...base, bookingIds: ["gone"] })).toContain("no longer in the list");
});
