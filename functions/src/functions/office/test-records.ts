// Office, Customers, Records. The owner sees every customer with what is stored about them, picks the test ones, sees
// what would go, removes it, and can bring it back. See lib/test-records.ts.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { onTheApp, recordOf, vehicleSnapshotLabel, type Booking, type Customer, type Payment, type ServiceJob, type Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { addGoogleEmails, markAppCustomers } from "../../lib/app-customers.js";
import { findTestRecords, planOf, putBack, removeRecords } from "../../lib/test-records.js";
import { getCustomerRecordsSchema, removeTestRecordsSchema, restoreTestRecordsSchema, type CustomerRecord, type JoinedRecord, type Removal, type RemovalPlan, type VisitRecord } from "../../schemas/test-data.js";

const options = { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck(), timeoutSeconds: 300, memory: "512MiB" } as const;
const group = <T>(rows: T[], by: (r: T) => string | null | undefined) => { const m = new Map<string, T[]>(); for (const r of rows) { const k = by(r); if (k) m.set(k, [...(m.get(k) ?? []), r]); } return m; };

export const getCustomerRecords = onCall(options, async (request): Promise<{ customers: CustomerRecord[]; removals: Removal[]; joins: JoinedRecord[] }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  validate(getCustomerRecordsSchema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "office.records");
  const db = getFirestore(), tenantId = user.claims.tenantId;
  await markAppCustomers(db);
  await addGoogleEmails(db, tenantId);
  const all = async <T>(name: string, ...fields: string[]) => (await db.collection(name).where("tenantId", "==", tenantId).select(...fields).get()).docs.map((d: QueryDocumentSnapshot) => recordOf<T>(d));
  const [customers, vehicles, bookings, jobs, payments, invoices, services, team, removals, joins] = await Promise.all([
    all<Customer>(COLLECTIONS.customers(), "name", "phone", "email", "authUid", "appSince", "createdAt", "deletedAt"),
    all<Vehicle>(COLLECTIONS.vehicles(), "ownerId", "make", "model", "registrationNumber", "deletedAt"),
    all<Booking>(COLLECTIONS.bookings(), "customerId", "serviceId", "lines", "vehicleSnapshot", "vehicleId", "scheduledDate", "status"),
    all<ServiceJob>(COLLECTIONS.jobs(), "customerId", "bookingId", "lines", "vehicleSnapshot", "vehicleId", "scheduledDate", "status"),
    all<Payment>(COLLECTIONS.payments(), "customerId", "bookingId", "jobId", "amount", "refundAmount", "status", "razorpayPaymentId"),
    all<{ id: string; customerId: string; bookingId?: string; jobId?: string }>(COLLECTIONS.invoices(), "customerId", "bookingId", "jobId"),
    all<{ id: string; name: string }>(COLLECTIONS.services(), "name"),
    all<{ id: string; authUid?: string }>(COLLECTIONS.employees(), "authUid"),
    db.collection(COLLECTIONS.cleanupSnapshots()).where("kind", "==", "test_removal").get(),
    db.collection(COLLECTIONS.cleanupSnapshots()).where("kind", "==", "customer_join").get(),
  ]);
  const serviceName = new Map(services.map((s) => [s.id, s.name])), cars = new Map(vehicles.map((v) => [v.id, v]));
  const carWords = (v: { make?: string | null; model?: string | null; registrationNumber?: string | null } | undefined) => [vehicleSnapshotLabel(v ? { make: v.make ?? null, model: v.model ?? null } : null), v?.registrationNumber].filter(Boolean).join(", ");
  const kept = (p: Payment) => (["completed", "partially_refunded", "refunded"].includes(p.status as string) ? Math.max(0, p.amount - (p.refundAmount ?? 0)) : 0);
  const jobsOf = group(jobs.filter((j) => j.bookingId), (j) => j.bookingId), logins = new Set([user.uid, ...team.map((e) => e.authUid)].filter(Boolean));
  const paidBy = { job: group(payments, (p) => p.jobId), booking: group(payments, (p) => p.bookingId), person: group(payments, (p) => p.customerId) };
  const billBy = { job: group(invoices, (i) => i.jobId), booking: group(invoices, (i) => i.bookingId), person: group(invoices, (i) => i.customerId) };
  const sums = (rows: Payment[]) => ({ paidPaise: rows.reduce((t, p) => t + kept(p), 0), onlinePaise: rows.filter((p) => p.razorpayPaymentId).reduce((t, p) => t + kept(p), 0) });
  const visit = (v: Booking | ServiceJob, kind: VisitRecord["kind"], its: ServiceJob[]): VisitRecord => {
    const pays = new Map([...(kind === "booking" ? paidBy.booking.get(v.id) ?? [] : []), ...its.flatMap((j) => paidBy.job.get(j.id) ?? [])].map((p) => [p.id, p]));
    const bills = new Set([...(kind === "booking" ? billBy.booking.get(v.id) ?? [] : []), ...its.flatMap((j) => billBy.job.get(j.id) ?? [])].map((i) => i.id));
    const lines = its[0]?.lines ?? v.lines ?? [];
    return { id: v.id, kind, what: lines.map((l) => l.name).join(", ") || serviceName.get((v as Booking).serviceId) || "Visit", car: carWords(v.vehicleSnapshot ?? cars.get(v.vehicleId)), date: v.scheduledDate ?? "", status: its[0]?.status ?? v.status, ...sums([...pays.values()]), bills: bills.size };
  };
  const known = new Set(bookings.map((b) => b.id));
  const visits = group([...bookings.map((b) => ({ who: b.customerId, v: visit(b, "booking", jobsOf.get(b.id) ?? []) })), ...jobs.filter((j) => !j.bookingId || !known.has(j.bookingId)).map((j) => ({ who: j.customerId, v: visit(j, "walkin", [j]) }))], (x) => x.who);
  const owned = group(vehicles.filter((v) => !v.deletedAt), (v) => v.ownerId);
  // The same customers as every other list. Someone who left stays only while a visit or payment of theirs can still be removed.
  const shown = customers.filter((c) => !c.deletedAt || visits.has(c.id) || paidBy.person.has(c.id));
  return {
    customers: shown.map((c) => ({
      id: c.id, name: c.name || "No name", phone: c.phone ?? "", email: c.email ?? "", onApp: onTheApp(c), appSince: c.appSince ?? null, addedAt: c.createdAt ?? "", team: logins.has(c.id) || logins.has(c.authUid), deleted: !!c.deletedAt,
      cars: (owned.get(c.id) ?? []).map(carWords).filter(Boolean), visits: (visits.get(c.id) ?? []).map((x) => x.v).sort((a, b) => b.date.localeCompare(a.date)),
      ...sums(paidBy.person.get(c.id) ?? []), bills: billBy.person.get(c.id)?.length ?? 0,
    })).sort((a, b) => b.addedAt.localeCompare(a.addedAt)),
    joins: joins.docs.filter((d) => d.get("tenantId") === tenantId && d.get("state") === "joined").map((d) => ({ id: d.id, at: String(d.get("createdAt")), names: d.get("names") as string[] })).sort((a, b) => b.at.localeCompare(a.at)),
    removals: removals.docs.filter((d) => d.get("tenantId") === tenantId).map((d) => ({ id: d.id, at: String(d.get("createdAt")), names: d.get("names") as string[], records: Number(d.get("records")), state: d.get("state") as Removal["state"] })).sort((a, b) => b.at.localeCompare(a.at)),
  };
});

export const removeTestRecords = onCall(options, async (request): Promise<RemovalPlan> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(removeTestRecordsSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "office.removeRecords");
  const db = getFirestore(), tenantId = user.claims.tenantId;
  const found = await findTestRecords(db, tenantId, { customerIds: data.customerIds, bookingIds: data.bookingIds, walkinIds: data.walkinIds, listingIds: data.listingIds, leadIds: data.leadIds, paperIds: data.paperIds, films: data.films }, user.uid);
  const plan = planOf(found);
  if (data.key === undefined) return plan;
  if (plan.stops.length) throw new HttpsError("failed-precondition", plan.stops[0]!);
  if (plan.key !== data.key) throw new HttpsError("aborted", "Something changed since you looked. Check again what goes.");
  const ref = db.collection(COLLECTIONS.cleanupSnapshots()).doc(), now = new Date().toISOString();
  const names = [...found.docs.values()].filter((d) => d.snap.ref.parent.id === COLLECTIONS.customers()).map((d) => String(d.snap.get("name") || "No name"));
  const visits = data.bookingIds.length + data.walkinIds.length;
  const cars = (data.listingIds ?? []).map((x) => found.docs.get(`${COLLECTIONS.carListings()}/${x}`)?.snap).map((l) => `${l?.get("make")} ${l?.get("model")} for sale`);
  const many = (n: number | undefined, one: string, more: string) => (n ? [`${n} ${n === 1 ? one : more}`] : []);
  const waiting = [...many(data.leadIds?.length, "buyer", "buyers"), ...many(data.paperIds?.length, "paper", "papers"), ...many(data.films?.length, "film or coating", "films or coatings")];
  await ref.set({ kind: "test_removal", tenantId, names: [...names, ...cars, ...waiting, ...(visits ? [visits === 1 ? "1 visit" : `${visits} visits`] : [])], records: plan.records, state: "removing", by: user.uid, createdAt: now });
  try { await removeRecords(db, ref.id, tenantId, found); } catch (e) {
    // Each part was copied and removed together, so what went can be brought back and the rest is untouched.
    if ((e as { code?: number }).code === 9) throw new HttpsError("aborted", "Something changed while removing. Refresh and check again.");
    throw e;
  }
  await db.runTransaction(async (tx) => {
    tx.update(ref, { state: "removed" });
    writeAuditLog(tx, { action: "testdata.removed", entityType: "TestData", entityId: ref.id, user, studioId: null, after: { records: plan.records }, metadata: { customers: names.length, visits } });
  });
  return { ...plan, removalId: ref.id };
});

export const restoreTestRecords = onCall(options, async (request): Promise<{ restored: number }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(restoreTestRecordsSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "office.removeRecords");
  const db = getFirestore(), ref = db.collection(COLLECTIONS.cleanupSnapshots()).doc(data.removalId), head = await ref.get();
  if (!head.exists || head.get("tenantId") !== user.claims.tenantId || head.get("kind") !== "test_removal") throw new HttpsError("not-found", "Nothing to bring back.");
  if (head.get("state") === "restored") return { restored: 0 };
  const restored = await putBack(db, ref.id, user.claims.tenantId);
  await db.runTransaction(async (tx) => {
    tx.update(ref, { state: "restored" });
    writeAuditLog(tx, { action: "testdata.restored", entityType: "TestData", entityId: ref.id, user, studioId: null, after: { records: restored } });
  });
  return { restored };
});
