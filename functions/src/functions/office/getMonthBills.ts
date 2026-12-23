import { onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Customer, Invoice, Payment, Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertStudio } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { getMonthBillsSchema } from "../../schemas/office.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { readMonthBills } from "../../lib/month-bills.js";
import { istPeriod } from "../../lib/payment-money.js";

/** Admin: every bill dated in one month, ready to print or put in a spreadsheet for the accountant. */
export const getMonthBills = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(getMonthBillsSchema, request.data);
  assertStudio(user, data.studioId, "Bills");
  await enforceRateLimit(subjectFrom(user), "office.report");
  const db = getFirestore();
  const tenantId = user.claims.tenantId;
  const { invoices, visits } = await readMonthBills(db, tenantId, data.studioId, data.month);

  async function lookup<T>(collection: string, ids: (string | null | undefined)[]): Promise<Map<string, T>> {
    const wanted = [...new Set(ids.filter((x): x is string => !!x))];
    if (!wanted.length) return new Map();
    const rows = await db.getAll(...wanted.map((id) => db.collection(collection).doc(id)));
    return new Map(rows.filter((d) => d.exists && d.get("tenantId") === tenantId).map((d) => [d.id, d.data() as T]));
  }
  // Older bills carry no copy of the name or car, so those are read from the live records.
  const { from, to } = istPeriod(data.month);
  const [customers, vehicles, payments, ...charges] = await Promise.all([
    lookup<Customer>(COLLECTIONS.customers(), invoices.filter((i) => !i.customerSnapshot).map((i) => i.customerId)),
    lookup<Vehicle>(COLLECTIONS.vehicles(), invoices.filter((i) => !i.vehicleSnapshot).map((i) => i.vehicleId)),
    lookup<Payment>(COLLECTIONS.payments(), invoices.map((i) => i.paymentId)),
    ...[COLLECTIONS.visitCancellationChargeInvoices(), COLLECTIONS.visitRetainedTransportInvoices()].map((c) => db.collection(c).where("issuedAt", ">=", from).where("issuedAt", "<", to).get()),
  ]);
  const row = (i: Invoice) => {
    const { publicToken: _token, pdfUrl: _url, pdfStoragePath: _path, ...invoice } = i;
    const v = i.vehicleSnapshot ?? vehicles.get(i.vehicleId ?? "");
    return {
      invoice,
      customerName: i.customerSnapshot?.name ?? customers.get(i.customerId ?? "")?.name ?? null,
      vehicle: v ? { make: v.make ?? "", model: v.model ?? "", registrationNumber: v.registrationNumber ?? "" } : null,
      method: payments.get(i.paymentId ?? "")?.method ?? null,
    };
  };
  await db.runTransaction(async (tx) => writeAuditLog(tx, { action: "invoice.month_downloaded", entityType: "Invoice", entityId: data.month, user, studioId: data.studioId, after: { month: data.month, bills: invoices.length + visits.length } }));
  return {
    month: data.month,
    bills: invoices.map(row),
    visitBills: visits,
    /** Cancellation and transport bills have their own page and are not in the file. */
    separateBills: charges.reduce((n, s) => n + s.docs.filter((d) => d.get("tenantId") === tenantId && d.get("studioId") === data.studioId).length, 0),
  };
});
