// One person, one record (owner, 28 Dec 2026): found by the Google email at sign-in, or joined in Office.
import { expect, it } from "vitest";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type DocumentData } from "firebase-admin/firestore";
import { FIRST_TENANT_ID as T } from "@autodeck/core";
import { createWalkinCustomer } from "../../functions/auth/createWalkinCustomer.js";
import { setupCustomerProfile } from "../../functions/auth/setupCustomerProfile.js";
import { updateCustomerContact } from "../../functions/auth/updateCustomerContact.js";
import { joinCustomers, keepCustomersApart } from "../../functions/customer/joinCustomers.js";
import { getCustomerRecords } from "../../functions/office/test-records.js";
import { createCheckoutOrder } from "../../functions/payment/createCheckoutOrder.js";
import { resolveCustomerDocId } from "../../lib/customer-identity.js";
import type { JoinPlan } from "../../schemas/customer.js";

const db = getFirestore(), at = "2026-12-01T10:00:00.000Z";
let n = 0;
type Fn = { run: (r: never) => unknown };
const as = async <R,>(fn: Fn, auth: object, data: object = {}) => (await fn.run({ data, auth } as never)) as R;
const admin = { uid: "jc-admin", token: { role: "admin", tenantId: T, studioId: null } };
const staff = { uid: "jc-staff", token: { role: "studio", tenantId: T, studioId: "s" } };
const join = (a: string, b: string, key?: string) => as<JoinPlan>(joinCustomers, admin, { customerIds: [a, b], ...(key ? { key } : {}) });
const read = async (path: string) => (await db.doc(path).get()).data() as DocumentData;

function world() {
  const t = `jc${Date.now()}${n++}`, id = (x: string) => `${t}-${x}`, mail = (x: string) => `${t}${x}@gmail.com`;
  const put = (path: string, d: object) => db.doc(path).set({ tenantId: T, ...d });
  const person = (x: string, d: object = {}) => put(`customers/${id(x)}`, { id: id(x), name: x, phone: "", email: "", authUid: "", appSince: null, notificationPrefs: { push: false, quietMode: true }, createdAt: at, updatedAt: at, deletedAt: null, ...d });
  const app = (x: string, d: object = {}) => person(x, { authUid: id(x), appSince: at, email: mail(x), notificationPrefs: { push: true, quietMode: false }, createdAt: "2026-12-02T10:00:00.000Z", ...d });
  const visit = async (who: string, v: string, status = "DELIVERED") => {
    await put(`vehicles/${id(`${v}-car`)}`, { ownerId: id(who), make: "Kia", model: "Seltos", registrationNumber: `GJ01${v}`, deletedAt: null });
    await put(`vehicles/${id(`${v}-car`)}/protections/p`, { customerId: id(who) });
    await put(`bookings/${id(v)}`, { customerId: id(who), vehicleId: id(`${v}-car`), status: status === "DELIVERED" ? "COMPLETED" : "CONFIRMED" });
    await put(`jobs/${id(v)}`, { customerId: id(who), bookingId: id(v), vehicleId: id(`${v}-car`), status });
    await put(`payments/${id(v)}`, { customerId: id(who), jobId: id(v), amount: 100, status: "completed" });
    await put(`jobPerformedWork/${id(v)}`, { ledger: { scope: { customerId: id(who) }, lines: [{ approvedByCustomerId: id(who) }] } });
  };
  const google = async (x: string, d: object = {}, data: object = {}) => {
    await getAuth().createUser({ uid: id(x), email: mail(x) }).catch(() => undefined);
    return as<{ customer: DocumentData | null; customerId: string | null; isNew: boolean; welcomeBack: boolean }>(setupCustomerProfile, { uid: id(x), token: { email: mail(x), email_verified: true, name: "Google Name", ...d } }, data);
  };
  return { id, mail, put, person, app, visit, google };
}

it("signing in with Google opens the record made at the counter, with its visits, and it can pay", async () => {
  const w = world();
  await w.person("walkin", { email: w.mail("asha"), name: "Asha", phone: "+919800000001" });
  await w.visit("walkin", "v");
  const r = await w.google("asha");
  expect(r).toMatchObject({ customerId: w.id("walkin"), isNew: false, welcomeBack: true, customer: { name: "Asha" } });
  expect(await read(`customers/${w.id("walkin")}`)).toMatchObject({ authUid: w.id("asha"), notificationPrefs: { push: true } });
  expect((await db.doc(`customers/${w.id("asha")}`).get()).exists).toBe(false);
  expect(await resolveCustomerDocId(db as never, "customers", T, w.id("asha"))).toBe(w.id("walkin"));
  // Only the first time is a welcome.
  expect(await w.google("asha")).toMatchObject({ customerId: w.id("walkin"), welcomeBack: false });
  // Their own bill opens; it stops only because it is already paid. Nobody else can open it.
  Object.assign(process.env, { RAZORPAY_KEY_ID: "k", RAZORPAY_KEY_SECRET: "s" });
  const pay = (uid: string) => as(createCheckoutOrder, { uid, token: { role: "customer", tenantId: T } }, { paymentId: w.id("v") });
  await expect(pay(w.id("asha"))).rejects.toThrow("already closed");
  await w.app("other");
  await expect(pay(w.id("other"))).rejects.toThrow("Cannot pay");
});

it("never links by an email Google has not verified, by mobile, or to someone who left", async () => {
  const w = world();
  await w.person("walkin", { email: w.mail("a"), phone: "+919800000002" });
  expect(await w.google("a", { email_verified: false })).toMatchObject({ customerId: w.id("a"), isNew: true, welcomeBack: false });
  await w.person("gone", { email: w.mail("b"), deletedAt: at });
  await w.person("elsewhere", { email: w.mail("b"), tenantId: "other" });
  expect(await w.google("b", {}, { onlyKnown: true })).toMatchObject({ customer: null, customerId: null });
  expect((await db.doc(`customers/${w.id("b")}`).get()).exists).toBe(false);
  expect(await w.google("b")).toMatchObject({ customerId: w.id("b"), isNew: true });
});

it("keeps the mobile a customer gives in the app, once, and shows Office which Google account each one is", async () => {
  const w = world(), first = "+919800000011";
  expect(await w.google("a", {}, { name: "Asha", phone: first })).toMatchObject({ isNew: true, customer: { phone: first } });
  await w.google("a", {}, { phone: "+919800000012" });
  expect(await read(`customers/${w.id("a")}`)).toMatchObject({ phone: first });
  await expect(w.google("a", {}, { phone: "12345" })).rejects.toThrow();
  // An older record without a mobile gets it the next time they open the app.
  await w.app("b", { email: "", authUid: w.id("b") });
  await w.google("b", {}, { phone: "+919800000013" });
  expect(await read(`customers/${w.id("b")}`)).toMatchObject({ phone: "+919800000013", email: w.mail("b") });
  const logs = await db.collection("auditLog").where("entityId", "==", w.id("b")).get();
  expect(logs.docs.map((d) => d.get("action"))).toContain("customer.profile_updated");
  // Two people who both sign in: Office sees the missing email, and that they stay two.
  await getAuth().createUser({ uid: w.id("c"), email: w.mail("c"), emailVerified: true });
  await w.app("c", { email: "" });
  expect((await join(w.id("b"), w.id("c"))).stops).toEqual([expect.stringContaining("different Google account")]);
  expect(await read(`customers/${w.id("c")}`)).toMatchObject({ email: w.mail("c") });
});

it("lets only the office correct a saved mobile", async () => {
  const w = world(), save = (who: object, phone: string) => as(updateCustomerContact, who, { customerId: w.id("p"), phone });
  await w.person("p");
  await save(staff, "9800000021");
  await expect(save(staff, "9800000022")).rejects.toThrow("Only the office");
  await save(admin, "9800000022");
  expect(await read(`customers/${w.id("p")}`)).toMatchObject({ phone: "+919800000022" });
});

it("joins every unused record with the same email at sign-in", async () => {
  const w = world();
  await w.person("one", { email: w.mail("a") });
  await w.person("two", { email: w.mail("a"), createdAt: "2026-12-03T10:00:00.000Z" });
  await w.visit("two", "v");
  expect(await w.google("a")).toMatchObject({ customerId: w.id("one"), welcomeBack: true });
  expect((await db.doc(`customers/${w.id("two")}`).get()).exists).toBe(false);
  expect(await read(`jobs/${w.id("v")}`)).toMatchObject({ customerId: w.id("one") });
});

it("the counter finds the person before making a new record", async () => {
  const w = world(), phone = `+9198${String(Date.now()).slice(-8)}`;
  const add = (d: object) => as<{ customerId: string; created: boolean }>(createWalkinCustomer, staff, { name: "Asha", ...d });
  const first = await add({ phone });
  expect(first.created).toBe(true);
  expect(await add({ phone, email: w.mail("a") })).toMatchObject({ customerId: first.customerId, created: false });
  expect(await read(`customers/${first.customerId}`)).toMatchObject({ email: w.mail("a"), authUid: "" });
  expect(await w.google("a")).toMatchObject({ customerId: first.customerId, welcomeBack: true });
  // Back at the counter with only the email.
  expect(await add({ email: w.mail("a") })).toMatchObject({ customerId: first.customerId, created: false });
});

it("Office joins two records in one go and can take them apart again", async () => {
  const w = world();
  await Promise.all([w.app("asha"), w.person("walkin", { phone: "+919800000003" }), w.visit("walkin", "v"), w.visit("asha", "own"),
    w.put(`gifts/${w.id("g")}`, { buyerId: w.id("someone"), redeemedBy: w.id("walkin") }), w.put(`notifications/${w.id("n")}`, { userId: w.id("walkin") }), w.put(`bookings/${w.id("x")}`, { customerId: w.id("walkin"), tenantId: "other" })]);
  const plan = await join(w.id("walkin"), w.id("asha"));
  expect(plan).toMatchObject({ keep: { id: w.id("asha") }, gone: { id: w.id("walkin") }, stops: [], joinId: null });
  expect(Object.fromEntries(plan.counts.map((c) => [c.what, c.n]))).toEqual({ Cars: 1, Bookings: 1, "Job cards": 1, Payments: 1 });
  expect(await read(`jobs/${w.id("v")}`)).toMatchObject({ customerId: w.id("walkin") });

  await db.doc(`jobs/${w.id("v")}`).update({ note: "x" });
  await expect(join(w.id("walkin"), w.id("asha"), plan.key)).rejects.toThrow("Something changed");
  const { joinId } = await join(w.id("walkin"), w.id("asha"), (await join(w.id("walkin"), w.id("asha"))).key);
  for (const c of ["bookings", "jobs", "payments"]) expect((await read(`${c}/${w.id("v")}`))["customerId"], c).toBe(w.id("asha"));
  expect(await read(`vehicles/${w.id("v-car")}`)).toMatchObject({ ownerId: w.id("asha"), deletedAt: null });
  expect(await read(`vehicles/${w.id("v-car")}/protections/p`)).toMatchObject({ customerId: w.id("asha") });
  expect(await read(`jobPerformedWork/${w.id("v")}`)).toMatchObject({ ledger: { scope: { customerId: w.id("asha") }, lines: [{ approvedByCustomerId: w.id("asha") }] } });
  expect(await read(`gifts/${w.id("g")}`)).toMatchObject({ buyerId: w.id("someone"), redeemedBy: w.id("asha") });
  expect(await read(`notifications/${w.id("n")}`)).toMatchObject({ userId: w.id("asha") });
  expect(await read(`bookings/${w.id("x")}`)).toMatchObject({ customerId: w.id("walkin") });
  expect(await read(`customers/${w.id("asha")}`)).toMatchObject({ phone: "+919800000003", email: w.mail("asha"), createdAt: at });
  const { joins } = await as<{ joins: { id: string; names: string[] }[] }>(getCustomerRecords, admin);
  expect(joins.find((j) => j.id === joinId)).toMatchObject({ names: ["asha", "walkin"] });

  await db.doc(`bookings/${w.id("later")}`).set({ tenantId: T, customerId: w.id("asha") });
  await as(keepCustomersApart, admin, { joinId });
  expect(await read(`customers/${w.id("walkin")}`)).toMatchObject({ name: "walkin", phone: "+919800000003", notSameAs: [w.id("asha")] });
  expect(await read(`customers/${w.id("asha")}`)).toMatchObject({ phone: "", createdAt: "2026-12-02T10:00:00.000Z", notSameAs: [w.id("walkin")] });
  expect(await read(`jobs/${w.id("v")}`)).toMatchObject({ customerId: w.id("walkin") });
  expect(await read(`jobPerformedWork/${w.id("v")}`)).toMatchObject({ ledger: { scope: { customerId: w.id("walkin") } } });
  for (const x of ["own", "later"]) expect(await read(`bookings/${w.id(x)}`)).toMatchObject({ customerId: w.id("asha") });
});

it("keeps the counter record when its bills are sealed, and the sign-in moves to it", async () => {
  const w = world();
  await Promise.all([w.app("asha", { name: "Asha P" }), w.person("walkin"), w.visit("asha", "v"), w.put(`visitBills/${w.id("b")}`, { customerId: w.id("walkin") }), w.put(`notifications/${w.id("n")}`, { userId: w.id("asha") })]);
  const plan = await join(w.id("asha"), w.id("walkin"));
  expect(plan.keep.id).toBe(w.id("walkin"));
  await join(w.id("asha"), w.id("walkin"), plan.key);
  expect(await read(`customers/${w.id("walkin")}`)).toMatchObject({ authUid: w.id("asha"), name: "Asha P", email: w.mail("asha"), appSince: at });
  expect(await resolveCustomerDocId(db as never, "customers", T, w.id("asha"))).toBe(w.id("walkin"));
  expect(await read(`bookings/${w.id("v")}`)).toMatchObject({ customerId: w.id("walkin") });
  expect(await read(`notifications/${w.id("n")}`)).toMatchObject({ userId: w.id("asha") });
  expect(await w.google("asha")).toMatchObject({ customerId: w.id("walkin"), isNew: false, welcomeBack: false });
});

it("moves a Club plan with its hold, and hides the same car saved twice", async () => {
  const w = world();
  await Promise.all([w.app("asha"), w.person("walkin"), w.visit("walkin", "same"),
    w.put(`vehicles/${w.id("twin")}`, { ownerId: w.id("asha"), registrationNumber: "GJ 01 SAME", deletedAt: null }),
    w.put(`memberships/${w.id("m")}`, { customerId: w.id("walkin"), status: "active" }), w.put(`membershipClaims/${T}_${w.id("walkin")}`, { customerId: w.id("walkin"), membershipId: w.id("m") })]);
  const done = await join(w.id("asha"), w.id("walkin"), (await join(w.id("asha"), w.id("walkin"))).key);
  expect(await read(`membershipClaims/${T}_${w.id("asha")}`)).toMatchObject({ customerId: w.id("asha"), membershipId: w.id("m") });
  expect((await read(`vehicles/${w.id("twin")}`))["deletedAt"]).toBeTruthy();
  expect(await read(`vehicles/${w.id("same-car")}`)).toMatchObject({ ownerId: w.id("asha"), deletedAt: null });
  await as(keepCustomersApart, admin, { joinId: done.joinId });
  expect(await read(`vehicles/${w.id("twin")}`)).toMatchObject({ deletedAt: null });
  expect(await read(`membershipClaims/${T}_${w.id("walkin")}`)).toMatchObject({ membershipId: w.id("m") });
});

it("says plainly why two records cannot become one", async () => {
  const w = world(), why = async (a: string, b: string) => (await join(w.id(a), w.id(b))).stops.join(" ");
  await Promise.all([w.app("a"), w.app("b"), w.person("c"), w.person("d", { deletedAt: at }), w.put(`memberships/${w.id("m1")}`, { customerId: w.id("a"), status: "active" }), w.put(`memberships/${w.id("m2")}`, { customerId: w.id("c"), status: "pending" }),
    w.put(`visitBills/${w.id("b1")}`, { customerId: w.id("b") }), w.put(`carVisits/${w.id("b2")}`, { customerId: w.id("c") })]);
  expect(await why("a", "b")).toContain("different Google account");
  expect(await why("a", "c")).toContain("Club plan");
  expect(await why("b", "c")).toContain("one bill");
  expect(await why("a", "d")).toContain("no longer in the list");
  expect(await why("a", "a")).toContain("no longer in the list");
  await expect(join(w.id("a"), w.id("b"), "x")).rejects.toThrow("Google account");
  await expect(as(joinCustomers, staff, { customerIds: [w.id("a"), w.id("c")] })).rejects.toThrow();
  await expect(as(keepCustomersApart, staff, { customerIds: [w.id("a"), w.id("c")] })).rejects.toThrow();
});

it("two people Office told apart are not joined at the next sign-in", async () => {
  const w = world();
  await w.app("asha");
  await w.person("twin", { email: w.mail("asha") });
  await as(keepCustomersApart, admin, { customerIds: [w.id("asha"), w.id("twin")] });
  await w.google("asha");
  expect((await db.doc(`customers/${w.id("twin")}`).get()).exists).toBe(true);
});
