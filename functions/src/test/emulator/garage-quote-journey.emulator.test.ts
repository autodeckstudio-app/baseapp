// One garage quote system (owner, 10 Dec 2026; docs/GARAGE-QUOTES-PLAN.md):
// inspect, staff quote, office check, customer yes or no, reopen, office records a phone answer.
// Every step is audit-logged and alerts the right people.
import { it, expect } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { AuditLog, QuoteJourney } from "@autodeck/core";
import { updateServiceQuote, getServiceQuotes } from "../../functions/booking/serviceQuoteJourney.js";
import { buildNotification, buildStaffAlerts } from "../../lib/notification-events.js";

const db = getFirestore();
let sequence = 0;

async function fixture() {
  if (!process.env["FIRESTORE_EMULATOR_HOST"]?.startsWith("127.0.0.1:") || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw Error("Local demo emulator required");
  const id = `gq-${Date.now()}-${sequence++}`, tenantId = id, studioId = `s-${id}`, serviceId = `svc-${id}`;
  const customer = { id: `c-${id}`, uid: `uc-${id}`, vehicleId: `v-${id}` };
  await db.collection("customers").doc(customer.id).set({ id: customer.id, authUid: customer.uid, tenantId, deletedAt: null, name: "Fixture" });
  await db.collection("vehicles").doc(customer.vehicleId).set({ id: customer.vehicleId, tenantId, ownerId: customer.id, registrationNumber: "SYNTHETIC", make: "Fixture", model: "Fixture" });
  await db.collection("services").doc(serviceId).set({ id: serviceId, tenantId, active: true, name: "Garage repair", category: "garage", productKey: null, customerMenu: { home: "garage", family: "Mechanical" } });
  await db.collection("employees").doc(`staff-${id}`).set({ id: `staff-${id}`, tenantId, role: "studio", studioId, authUid: `us-${id}`, active: true });
  await db.collection("employees").doc(`office-${id}`).set({ id: `office-${id}`, tenantId, role: "admin", studioId: null, authUid: `ua-${id}`, active: true });
  const q: QuoteJourney = { id, tenantId, studioId, customerId: customer.id, scope: { serviceId, productKey: null, vehicleId: customer.vehicleId, coverage: "Garage repair" }, version: 1, phase: "inspection_arrived", offer: null, inspection: null, findings: null, acceptedRevision: null, bookingId: null, operations: {} };
  await db.collection("serviceQuoteJourneys").doc(id).set({ ...q, createdAt: new Date().toISOString() });
  const auth = { customer: { uid: customer.uid, token: { role: "customer", tenantId, studioId: null } }, staff: { uid: `us-${id}`, token: { role: "studio", tenantId, studioId } }, office: { uid: `ua-${id}`, token: { role: "admin", tenantId, studioId: null } } };
  let op = 0;
  const step = async (who: keyof typeof auth, command: Record<string, unknown>) => {
    const version = ((await db.collection("serviceQuoteJourneys").doc(id).get()).data() as QuoteJourney).version;
    return updateServiceQuote.run({ auth: auth[who], data: { id, operationId: `op-${op++}`, expectedVersion: version, command } } as never) as Promise<Record<string, unknown>>;
  };
  const audits = async () => (await db.collection("auditLog").where("entityId", "==", id).get()).docs.map((d) => d.data() as AuditLog).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { id, tenantId, studioId, customer, auth, step, audits };
}

const lines = [{ kind: "part", label: "Brake pads", amountPaise: 250000 }, { kind: "labour", label: "Fitting", amountPaise: 80000 }];
const offerFrom = (revision: number) => ({ revision, totalPaise: 330000, workingMinutes: 120, included: "Brake pads and fitting", excluded: "", termsVersion: "garage-v1", lines });

const alertTo = async (log: AuditLog) => (await buildStaffAlerts(db, log)).map((a) => a.userId).sort();

it("inspect, staff quote, office sends it, customer says no, reopens, office records a yes; all audited and alerted", async () => {
  const s = await fixture();
  await s.step("staff", { kind: "draft", draftRevision: 0, lines, findings: "Front pads worn" });
  // The office sends it back once, staff fix it.
  await expect(s.step("staff", { kind: "return_draft", draftRevision: 1, note: "Check rotor" })).rejects.toMatchObject({ code: "permission-denied" });
  await s.step("office", { kind: "return_draft", draftRevision: 1, note: "Check rotor" });
  const staffView = await s.step("staff", { kind: "draft", draftRevision: 1, lines, findings: "Front pads worn, rotor fine" });
  expect(staffView["draft"]).toMatchObject({ revision: 2, state: "with_office" });
  // The office may only send the exact lines staff wrote, with the summed total.
  await expect(s.step("office", { kind: "offer", offer: { ...offerFrom(1), totalPaise: 999 } })).rejects.toMatchObject({ code: "invalid-argument" });
  await s.step("office", { kind: "offer", offer: offerFrom(1) });

  // The customer sees the lines and their own timeline, never the staff draft or office notes.
  const mine = (await getServiceQuotes.run({ auth: s.auth.customer, data: {} } as never) as { quotes: Record<string, unknown>[] }).quotes[0]!;
  expect(mine["phase"]).toBe("offered");
  expect((mine["offer"] as { lines: unknown[] }).lines).toHaveLength(2);
  expect(mine["draft"]).toBeUndefined();
  expect(JSON.stringify(mine)).not.toContain("Check rotor");
  expect((mine["history"] as { event: string }[]).map((h) => h.event)).toEqual(["offer"]);

  await s.step("customer", { kind: "answer", decision: "decline", offerRevision: 1 });
  await s.step("customer", { kind: "reopen" });
  await s.step("customer", { kind: "answer", decision: "decline", offerRevision: 1 });
  await s.step("office", { kind: "reopen", note: "Customer called back" });
  const done = await s.step("office", { kind: "office_answer", decision: "accept", offerRevision: 1, channel: "phone", note: "Said yes on call" });
  expect(done).toMatchObject({ phase: "accepted", acceptedRevision: 1, officeAnswer: { channel: "phone" } });

  const staffList = (await getServiceQuotes.run({ auth: s.auth.office, data: { studioId: s.studioId } } as never) as { quotes: Record<string, unknown>[] }).quotes[0]!;
  expect((staffList["history"] as { event: string }[]).map((h) => h.event)).toEqual(["draft", "return_draft", "draft", "offer", "answer", "reopen", "answer", "reopen", "office_answer"]);

  const logs = await s.audits();
  expect(logs.map((l) => l.action)).toEqual(["draft", "return_draft", "draft", "offer", "answer", "reopen", "answer", "reopen", "office_answer"].map((k) => `serviceQuote.${k}`));
  expect(logs.every((l) => l.entityType === "ServiceQuote" && l.studioId === s.studioId)).toBe(true);

  // Alerts: draft goes to the office, sent back goes to the floor, the customer's no goes to both, offer and office answer reach the customer.
  expect(await alertTo(logs[0]!)).toEqual([`ua-${s.id}`]);
  expect(await alertTo(logs[1]!)).toEqual([`us-${s.id}`]);
  expect(await alertTo(logs[4]!)).toEqual([`ua-${s.id}`, `us-${s.id}`].sort());
  expect(await buildNotification(db, logs[3]!)).toMatchObject({ userId: s.customer.id, type: "quote_ready", entityType: "Quote", entityId: s.id });
  expect(await buildNotification(db, logs[5]!)).toBeNull(); // the customer's own reopen
  expect(await buildNotification(db, logs[7]!)).toMatchObject({ title: "Your quote is open again" });
  expect(await buildNotification(db, logs[8]!)).toMatchObject({ type: "quote_approved", title: "Price agreed" });
});

it("a staff quote cannot be written before the car is inspected, and a replayed step writes one audit entry", async () => {
  const s = await fixture();
  await db.collection("serviceQuoteJourneys").doc(s.id).update({ phase: "requested" });
  await expect(s.step("staff", { kind: "draft", draftRevision: 0, lines, findings: "x" })).rejects.toMatchObject({ code: "failed-precondition" });
  await db.collection("serviceQuoteJourneys").doc(s.id).update({ phase: "inspection_arrived" });
  const version = ((await db.collection("serviceQuoteJourneys").doc(s.id).get()).data() as QuoteJourney).version;
  const call = () => updateServiceQuote.run({ auth: s.auth.staff, data: { id: s.id, operationId: "same-op", expectedVersion: version, command: { kind: "draft", draftRevision: 0, lines, findings: "Pads worn" } } } as never);
  await call();
  await call();
  expect((await s.audits()).filter((l) => l.action === "serviceQuote.draft")).toHaveLength(1);
});

it("the team says no after the free check: it closes, the customer and the office are told", async () => {
  const s = await fixture();
  await db.collection("serviceQuoteJourneys").doc(s.id).update({ phase: "inspection_arrived" });
  expect(await s.step("staff", { kind: "close" })).toMatchObject({ phase: "declined", offer: null });
  const [log] = await s.audits();
  expect(log).toMatchObject({ action: "serviceQuote.close", performedByRole: "studio" });
  expect(await buildNotification(db, log!)).toMatchObject({ userId: s.customer.id, title: "We cannot take this one" });
  expect(await alertTo(log!)).toEqual([`ua-${s.id}`]);
  await expect(s.step("customer", { kind: "reopen" })).rejects.toThrow("The studio closed this request");
});

it("the office says no to a request in one step: it leaves the list, the customer is told and cannot reopen it, a price can still follow", async () => {
  const s = await fixture();
  await db.collection("serviceQuoteJourneys").doc(s.id).update({ phase: "requested" });
  await expect(s.step("staff", { kind: "close" })).rejects.toThrow("The office has this one now");
  await expect(s.step("customer", { kind: "close" })).rejects.toMatchObject({ code: "permission-denied" });
  expect(await s.step("office", { kind: "close" })).toMatchObject({ phase: "declined", offer: null });
  await expect(s.step("customer", { kind: "reopen" })).rejects.toThrow("The studio closed this request");
  await expect(s.step("office", { kind: "close" })).rejects.toThrow("already closed");
  const logs = await s.audits();
  expect(logs.map((l) => l.action)).toEqual(["serviceQuote.close"]);
  expect(await buildNotification(db, logs[0]!)).toMatchObject({ userId: s.customer.id, type: "quote_declined", title: "We cannot take this one" });
  expect(await s.step("office", { kind: "offer", offer: { revision: 1, totalPaise: 330000, workingMinutes: 120, included: "Brake pads and fitting", excluded: "", termsVersion: "garage-v1" } })).toMatchObject({ phase: "offered" });
});
