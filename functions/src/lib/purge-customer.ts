import type { DocumentReference, Firestore, QueryDocumentSnapshot } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { visitReturnHash } from "./visit-service-return-state.js";

export const ANONYMISED_NAME = "Deleted customer";

export interface PurgeSummary {
  recordsDeleted: number;
  recordsAnonymised: number;
  filesDeleted: number;
  customerAnonymised: boolean;
}

/** The part of a Storage bucket the purge needs. */
export interface PurgeBucket {
  getFiles(options: { prefix: string }): Promise<[Array<{ name: string; delete(options?: { ignoreNotFound?: boolean }): Promise<unknown> }>, ...unknown[]]>;
}

type Patch = Record<string, unknown>;

/**
 * Finds the customer record behind a deletion request. A walk-in who later signed in keeps the
 * record made at the counter, so its id is not the sign-in id. Older requests stored only the
 * sign-in id, so this is looked up when the request is processed. A record already anonymised by
 * an earlier, interrupted run is found again. Throws when nothing or more than one record matches.
 */
export async function findCustomerForPurge(db: Firestore, tenantId: string, authUid: string): Promise<string> {
  const customers = db.collection(COLLECTIONS.customers());
  const direct = await customers.doc(authUid).get();
  if (direct.exists && direct.get("tenantId") === tenantId) return authUid;
  const bound = (await customers.where("authUid", "==", authUid).get()).docs.filter((d) => d.get("tenantId") === tenantId);
  if (bound.length !== 1) throw new Error(bound.length ? "More than one customer record is linked to this account." : "No customer record is linked to this account.");
  return bound[0]!.id;
}

/**
 * Erases one customer's personal data after the retention rules the owner set:
 * - kept: invoices, payments, bookings, jobs, warranties, inspections. They only point at the customer id and stay
 *   valid for 8 years. The name copy on invoices is anonymised. Plates stay on the vehicle record for warranty.
 * - anonymised: the customer record, sale listings, buyer enquiries, reviews, pickup and delivery addresses, activity log.
 * - deleted: notifications, push tokens, car documents, the driving licence, car photos, messages, sharing links, sign-in codes.
 * `customerId` is the customer record; `authUid` is the sign-in account. Records may carry either, so both are searched.
 * Safe to run again: a second run finds nothing left to do. The Auth user is removed by the caller.
 */
export async function purgeCustomerData(
  db: Firestore, bucket: PurgeBucket, who: { tenantId: string; customerId: string; authUid: string }, nowIso: string,
): Promise<PurgeSummary> {
  const { tenantId, customerId } = who;
  const ids = [...new Set([customerId, who.authUid])];
  const summary: PurgeSummary = { recordsDeleted: 0, recordsAnonymised: 0, filesDeleted: 0, customerAnonymised: false };

  const rowsOf = async (collection: string, field: string): Promise<QueryDocumentSnapshot[]> => {
    const pages = await Promise.all(ids.map((id) => db.collection(collection).where(field, "==", id).get()));
    return pages.flatMap((p) => p.docs).filter((d) => !d.get("tenantId") || d.get("tenantId") === tenantId);
  };
  const remove = async (ref: DocumentReference) => { await ref.delete(); summary.recordsDeleted += 1; };
  /** Writes only the fields that still hold something, so a repeat run changes nothing. */
  const blank = async (row: QueryDocumentSnapshot, patch: Patch) => {
    const left = Object.fromEntries(Object.entries(patch).filter(([k, v]) => row.get(k) !== undefined && JSON.stringify(row.get(k)) !== JSON.stringify(v)));
    if (!Object.keys(left).length) return;
    await row.ref.update({ ...left, updatedAt: nowIso });
    summary.recordsAnonymised += 1;
  };
  const removeFiles = async (prefix: string) => {
    const [files] = await bucket.getFiles({ prefix });
    for (const f of files) { await f.delete({ ignoreNotFound: true }); summary.filesDeleted += 1; }
  };

  // Files first: a failure here stops the run before the records that point at them are gone.
  const vehicles = await rowsOf(COLLECTIONS.vehicles(), "ownerId");
  const deletedVehicles = await rowsOf(COLLECTIONS.deletedVehicles(), "ownerId");
  const papers = await rowsOf(COLLECTIONS.papers(), "customerId");
  // A car sold to someone else has a new owner and new files. Only this customer's own papers go from its folder.
  for (const id of new Set([...vehicles, ...deletedVehicles].map((d) => d.id))) await removeFiles(`${tenantId}/vehicles/${id}/`);
  for (const p of papers) await removeFiles(`${tenantId}/vehicles/${p.get("vehicleId")}/paper-${p.id}.`);
  for (const id of ids) await removeFiles(`${tenantId}/customers/${id}/`);
  // Records joined into this one: the copies kept to take them apart, and the old record's own files.
  for (const row of await rowsOf(COLLECTIONS.cleanupSnapshots(), "keepId")) {
    if (row.get("goneId")) await removeFiles(`${tenantId}/customers/${row.get("goneId")}/`);
    await remove(row.ref);
  }
  // Things the office took out earlier keep a copy so they can come back. Their papers, cars for sale and enquiries leave with them.
  for (const field of ["customerId", "ownerId", "sellerId", "buyerId"]) for (const row of await rowsOf(COLLECTIONS.cleanupSnapshots(), `data.${field}`)) {
    const [kind, id] = String(row.get("path") ?? "").split("/");
    if (kind !== COLLECTIONS.papers() && kind !== COLLECTIONS.vehicles() && kind !== COLLECTIONS.carListings() && kind !== COLLECTIONS.carLeads()) continue;
    if (kind === COLLECTIONS.papers()) await removeFiles(`${tenantId}/vehicles/${row.get("data.vehicleId")}/paper-${id}.`);
    if (kind === COLLECTIONS.vehicles() && String(row.get("path")).split("/").length === 2) await removeFiles(`${tenantId}/vehicles/${id}/`);
    if (kind === COLLECTIONS.carListings()) for (const path of (row.get("data.photoPaths") as string[] | undefined) ?? []) if (path.startsWith(`${tenantId}/listings/`)) await removeFiles(path);
    await remove(row.ref);
  }
  const listings = await rowsOf(COLLECTIONS.carListings(), "sellerId");
  for (const l of listings) for (const path of (l.get("photoPaths") as string[] | undefined) ?? []) if (path.startsWith(`${tenantId}/listings/`)) await removeFiles(path);

  for (const [collection, field] of [
    [COLLECTIONS.notifications(), "userId"],
    [COLLECTIONS.customerMessages(), "customerId"],
    [COLLECTIONS.jobMessages(), "customerId"],
    [COLLECTIONS.carReportLinks(), "customerId"],
    [COLLECTIONS.pickupQuotes(), "customerId"],
    [COLLECTIONS.claimChallenges(), "customerDocId"],
  ] as const) for (const row of await rowsOf(collection, field)) await remove(row.ref);
  for (const p of papers) await remove(p.ref);
  for (const id of ids) {
    const token = db.collection(COLLECTIONS.pushTokens()).doc(id);
    if ((await token.get()).exists) await remove(token);
  }

  // Their cars leave every list with them. Old visits and bills keep their own copy of the car.
  for (const row of vehicles) {
    await blank(row, { photoUrl: null, rcPhotoUrl: null });
    if (!row.get("deletedAt")) await row.ref.update({ deletedAt: nowIso, updatedAt: nowIso });
  }
  for (const row of listings) {
    await blank(row, { sellerName: null, sellerPhone: null, registrationNumber: null, description: null, adminNotes: null, photoPaths: [], ...(row.get("status") === "sold" ? {} : { status: "expired" }) });
  }
  for (const row of await rowsOf(COLLECTIONS.carLeads(), "buyerId")) await blank(row, { buyerName: ANONYMISED_NAME, buyerPhone: null, note: null, status: "closed" });
  for (const row of await rowsOf(COLLECTIONS.reviews(), "customerId")) await blank(row, { comment: "" });
  for (const row of await rowsOf(COLLECTIONS.pickupRequests(), "customerId")) await blank(row, { address: "", note: "", staffNote: "" });
  for (const collection of ["visitRequests", "visitCoordinationRequests"]) {
    for (const row of await rowsOf(collection, "customerId")) await blank(row, { customerName: ANONYMISED_NAME, customerPhone: null, problem: "", notes: "", photo: null });
  }
  for (const row of await rowsOf(COLLECTIONS.storeOrders(), "customerId")) await blank(row, { address: null, note: null, giftNote: null });

  // Invoices stay, but the customer name copied onto them is anonymised. Sealed ones get a fresh seal.
  for (const collection of [COLLECTIONS.invoices(), COLLECTIONS.visitInvoices(), COLLECTIONS.visitCancellationChargeInvoices(), COLLECTIONS.visitRetainedTransportInvoices()]) {
    for (const row of await rowsOf(collection, "customerId")) {
      const raw = row.data();
      if (!raw["customerSnapshot"] || raw["customerSnapshot"].name === ANONYMISED_NAME) continue;
      const customerSnapshot = { name: ANONYMISED_NAME };
      await row.ref.update(raw["snapshotHash"] ? { customerSnapshot, snapshotHash: visitReturnHash({ ...raw, customerSnapshot, snapshotHash: undefined }) } : { customerSnapshot });
      summary.recordsAnonymised += 1;
    }
  }

  // The activity log keeps what happened and when, without who this person was.
  const personal = /name|phone|email|address/i;
  const scrub = (o: unknown): unknown => (o && typeof o === "object" && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, personal.test(k) && v ? ANONYMISED_NAME : v])) : o);
  for (const row of await rowsOf(COLLECTIONS.auditLog(), "performedBy")) await blankLog(row, { performedByName: ANONYMISED_NAME });
  for (const row of await rowsOf(COLLECTIONS.auditLog(), "entityId")) {
    await blankLog(row, { before: scrub(row.get("before")), after: scrub(row.get("after")), ...(row.get("targetLabel") ? { targetLabel: ANONYMISED_NAME } : {}) });
  }
  async function blankLog(row: QueryDocumentSnapshot, patch: Patch) {
    const left = Object.fromEntries(Object.entries(patch).filter(([k, v]) => row.get(k) && JSON.stringify(row.get(k)) !== JSON.stringify(v)));
    if (!Object.keys(left).length) return;
    await row.ref.update(left);
    summary.recordsAnonymised += 1;
  }

  // Last, so an interrupted run is picked up again with the record still findable.
  const ref = db.collection(COLLECTIONS.customers()).doc(customerId);
  const customer = await ref.get();
  if (!customer.exists || customer.get("tenantId") !== tenantId) throw new Error("Customer record not found.");
  if (!customer.get("anonymisedAt")) {
    await ref.update({ name: ANONYMISED_NAME, phone: "", email: null, licensePhotoUrl: null, deletedAt: customer.get("deletedAt") ?? nowIso, anonymisedAt: nowIso, updatedAt: nowIso });
  }
  summary.customerAnonymised = true;
  return summary;
}
