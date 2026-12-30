// Test data out of the live business (owner, 25 Dec 2026). The owner picks people and visits; this finds every record
// that belongs to them, and only those. Each record is copied and deleted in the same write, so nothing is ever gone
// without its copy, and a run that stops half way can simply be run again.
import { createHash } from "node:crypto";
import type { DocumentData, DocumentSnapshot, Firestore } from "firebase-admin/firestore";
import { COLLECTIONS, COLLECTION_GROUPS } from "@autodeck/database";
import { BAY_RESERVATIONS } from "./bay-reservations.js";
import { PAPER_LOCKS } from "./paper-numbers.js";
import type { RemovalPlan } from "../schemas/test-data.js";

type Key = keyof typeof COLLECTIONS;
type Rule = { what: string; /** Fields that name a person. */ person?: string[]; /** Fields that name a visit, a payment or a listing. */ link?: string[]; /** The record's own id is the person's or the visit's id. */ byId?: "person" | "visit"; /** A copy the server writes by itself. */ copy?: true };

/** What belongs to a person or a visit, and by which field. */
export const REMOVED: Partial<Record<Key, Rule>> = {
  customers: { what: "Customers", byId: "person" },
  vehicles: { what: "Cars", person: ["ownerId"] },
  deletedVehicles: { what: "Removed cars", person: ["ownerId"] },
  bookings: { what: "Bookings", person: ["customerId"], byId: "visit" },
  customerBookings: { what: "Copies", person: ["customerId"], byId: "visit", copy: true },
  jobs: { what: "Job cards", person: ["customerId"], link: ["bookingId"], byId: "visit" },
  payments: { what: "Payments", person: ["customerId"], link: ["bookingId", "jobId"] },
  customerPayments: { what: "Copies", person: ["customerId"], link: ["jobId"], copy: true },
  invoices: { what: "Bills", person: ["customerId"], link: ["bookingId", "jobId"] },
  approvals: { what: "Approvals", person: ["customerId"], link: ["bookingId", "jobId"] },
  customerApprovals: { what: "Copies", person: ["customerId"], link: ["jobId"], copy: true },
  adminApprovalRequests: { what: "Requests to the office", link: ["targetId"] },
  inspections: { what: "Check-ups", person: ["customerId"], link: ["bookingId", "jobId"] },
  warranties: { what: "Warranties", person: ["customerId"], link: ["bookingId", "jobId"] },
  memberships: { what: "Club plans", person: ["customerId"] },
  membershipClaims: { what: "Club plans on hold", person: ["customerId"] },
  papers: { what: "Papers", person: ["customerId"] },
  customerPapers: { what: "Copies", person: ["customerId"], copy: true },
  gifts: { what: "Gifts", person: ["buyerId"] },
  giftSecrets: { what: "Gift codes", person: ["buyerId"] },
  giftPurchaseSlots: { what: "Gifts being bought", byId: "person" },
  storeOrders: { what: "Store orders", person: ["customerId"] },
  carListings: { what: "Cars for sale", person: ["sellerId"] },
  carLeads: { what: "Buyers", person: ["buyerId"], link: ["listingId"] },
  reviews: { what: "Ratings", person: ["customerId"], link: ["bookingId", "jobId"] },
  notifications: { what: "Alerts", person: ["userId"] },
  pushTokens: { what: "Phones", byId: "person" },
  customerMessages: { what: "Messages", person: ["customerId"] },
  jobMessages: { what: "Messages", person: ["customerId"], link: ["jobId"] },
  bookingIntents: { what: "Booking steps", person: ["customerId"], link: ["bookingId"] },
  bookingCancelIntents: { what: "Booking steps", person: ["customerId"], link: ["bookingId"], byId: "visit" },
  pickupRequests: { what: "Pickups", person: ["customerId"], link: ["bookingId", "jobId"] },
  pickupQuotes: { what: "Pickups", person: ["customerId"] },
  pickupHandovers: { what: "Pickups", link: ["bookingId", "requestId"] },
  quoteDrafts: { what: "Quotes", person: ["customerId"], link: ["bookingId"], byId: "visit" },
  serviceQuoteJourneys: { what: "Quotes", person: ["customerId"], link: ["bookingId"] },
  consultApprovedDeltas: { what: "Quotes", person: ["customerId"], link: ["bookingId", "jobId"] },
  consultQuoteApprovals: { what: "Quotes", person: ["customerId"], link: ["bookingId", "jobId"] },
  refundRequests: { what: "Refunds", link: ["bookingId", "jobId", "paymentId"] },
  paymentRefunds: { what: "Refunds", link: ["bookingId", "jobId", "paymentId"] },
  offlineReceipts: { what: "Counter receipts", person: ["customerId"], link: ["jobId"] },
  offlineReturnObligations: { what: "Counter receipts", person: ["customerId"], link: ["jobId"] },
  offlineReturnRecords: { what: "Counter receipts", person: ["customerId"], link: ["jobId"] },
  jobPerformedWork: { what: "Work records", person: ["customerId"], link: ["jobId"], byId: "visit" },
  jobStageCommands: { what: "Work records", link: ["jobId"] },
  workRecordReceipts: { what: "Work records", link: ["jobId"] },
  carReportLinks: { what: "Shared car reports", person: ["customerId"] },
  claimChallenges: { what: "Sign-in codes", person: ["customerDocId"] },
  customerUidBindings: { what: "Sign-in links", person: ["customerDocId"], byId: "person" },
  accountDeletionRequests: { what: "Requests to leave", person: ["customerId"] },
};

/** Several services with one bill keep money across cars, so a person or visit found here is left alone. */
export const SHARED: readonly Key[] = [
  "carVisits", "combinedManualReturns", "visitIntakes", "visitIntakeRequests", "visitBills", "visitReceipts", "visitInvoices", "visitOnlineReceipts",
  "visitProviderAttempts", "visitProviderCaptures", "visitCancellationCharges", "visitCancellationReceipts", "visitServiceReturns", "visitHandovers",
];

/** Never touched: the studio itself, its team, stock, prices, day closes, the activity log, and what the payment company sent. */
export const KEPT: readonly Key[] = [
  "tenants", "webVitals", "carRequests", "carPictures", "routingUsage", "staffAlerts", "membershipPlans", "services", "employees", "attendance", "staffAccessRequests",
  "staffPins", "expenses", "inventoryItems", "inventoryTxns", "productStock", "productSupply", "vendors", "dailyClosings", "gallery", "stories", "offers", "giftAttempts", "studioConfig",
  "cleanupSnapshots", "auditLog", "invoiceCounters", "paymentEvents", "shopRateLimits", "storeProducts", "storeSettings", "storeCounters", "rateLimits",
  "bayLocks", "carListingSubmissions", "cashReconciliationAttempts", "cashReconciliations", "catalogueCustomerSnapshots", "catalogueDrafts",
  "catalogueNativeDescriptionOperations", "catalogueNativeDescriptionReviews", "cataloguePanelOperations", "cataloguePanelStates", "cataloguePublishLocks",
  "cataloguePublishedVersions", "cataloguePublishes", "catalogueRecoveryReviews", "catalogueRuntimeQualifications", "catalogueSourceAccessLocks",
  "catalogueSourcePriceBaselines", "catalogueSourcePriceImports", "catalogueSourcePriceReviews", "catalogueSourceRegistries", "catalogueSourceRuntimeGates",
  "localVisitDecisionRetirements", "salaries", "servicePrivate", "staffDocumentUploads", "staffDocuments", "staffLeave", "workTermSnapshots",
  // Parts of a shared visit. They exist only beside a record listed in SHARED, which already stops the removal.
  "visitBayReceipts", "visitBillHeads", "visitBillOperations", "visitCancellationChargeAttempts", "visitCancellationChargeInvoices",
  "visitCancellationChargeReceipts", "visitCancellationRestores", "visitCoveredCancellations", "visitGiftCancellations", "visitIntakeLocks",
  "visitJoinReceipts", "visitOnlineApplications", "visitProviderEvents", "visitProviderHeads", "visitProviderIngressReviews", "visitReceiptAttempts",
  "visitRefundIngress", "visitRetainedTransportInvoices", "visitScheduleReceipts", "visitServiceManualReturns", "visitServiceOnlineReturnCaptures",
  "visitServiceOnlineReturns", "visitServiceProviderRefunds", "visitServiceReturnApprovals", "visitServiceReturnPlans", "visitTransportClosures",
  "visitTransportProgressReceipts", "visitTransportRetentions",
];

export interface Chosen { customerIds: string[]; bookingIds: string[]; walkinIds: string[]; listingIds?: string[] | undefined; leadIds?: string[] | undefined; paperIds?: string[] | undefined; films?: { vehicleId: string; id: string }[] | undefined }
export interface Found { docs: Map<string, { snap: DocumentSnapshot; what: string; copy: boolean }>; stops: string[] }

const chunks = <T>(all: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));
const name = (k: Key) => (COLLECTIONS[k] as () => string)();
/** Money still on its way back must finish first, or the payment company would answer about a payment nobody can find. */
const MOVING = ["awaiting_second_approval", "reserved", "submitting", "submitted", "accepted", "ambiguous"];

/** Every record of the chosen people and visits. A record of another business is never included. */
export async function findTestRecords(db: Firestore, tenantId: string, chosen: Chosen, me: string): Promise<Found> {
  const docs: Found["docs"] = new Map(), stops: string[] = [];
  const people = new Set<string>(), visits = new Set<string>(), links = new Set<string>();
  const mine = (d: DocumentData) => !d["tenantId"] || d["tenantId"] === tenantId;
  const take = (snap: DocumentSnapshot, rule: Rule): boolean => {
    const data = snap.data();
    if (!data || !mine(data) || docs.has(snap.ref.path)) return false;
    docs.set(snap.ref.path, { snap, what: rule.what, copy: rule.copy === true });
    return true;
  };
  const read = async (col: string, ids: readonly string[]) => (ids.length ? (await Promise.all(chunks(ids, 100).map((some) => db.getAll(...some.map((id) => db.collection(col).doc(id)))))).flat() : []);
  const ask = async (col: string, field: string, ids: readonly string[]) => (await Promise.all(chunks(ids, 30).map((some) => db.collection(col).where(field, "in", some).get()))).flatMap((s) => s.docs);

  for (const c of await read(name("customers"), chosen.customerIds)) {
    const data = c.data();
    if (!data || !mine(data)) { stops.push("Someone you chose is no longer in the list. Refresh and look again."); continue; }
    people.add(c.id);
    if (data["authUid"]) people.add(String(data["authUid"]));
  }
  const team = await ask(name("employees"), "authUid", [...people]);
  if (people.has(me) || team.some((e) => mine(e.data()))) stops.push("One of them also signs in to the team or office app. Remove their visits instead of the person.");
  // A walk-in's job stands alone; a booking brings its job, and a job its booking.
  const jobs = await read(name("jobs"), chosen.walkinIds);
  if (jobs.some((j) => !j.exists || !mine(j.data()!)) || (await read(name("bookings"), chosen.bookingIds)).some((b) => !b.exists || !mine(b.data()!))) stops.push("A visit you chose is no longer in the list. Refresh and look again.");
  for (const v of [...chosen.bookingIds, ...jobs.flatMap((j) => [j.id, String(j.get("bookingId") ?? "")])]) if (v) visits.add(v);
  // A car for sale brings the people who asked about it.
  for (const l of await read(name("carListings"), chosen.listingIds ?? [])) if (take(l, { what: "Cars for sale" })) links.add(l.id); else stops.push("That car is no longer in the list. Refresh and look again.");
  // One waiting thing at a time: only itself goes. A film the studio has checked is a car's warranty record, so it stays.
  for (const [key, ids] of [["carLeads", chosen.leadIds], ["papers", chosen.paperIds]] as const) for (const d of await read(name(key), ids ?? [])) if (!take(d, REMOVED[key]!) && !docs.has(d.ref.path)) stops.push("Something you chose is already gone. Refresh and look again.");
  const films = (chosen.films ?? []).map((f) => db.doc(`${name("vehicles")}/${f.vehicleId}/${COLLECTION_GROUPS.protections}/${f.id}`));
  for (const f of films.length ? await db.getAll(...films) : []) {
    if (f.exists && f.get("status") !== "unverified") stops.push("A film or coating you chose is already checked, so it stays with its car.");
    else if (!take(f, { what: "Films and coatings" })) stops.push("Something you chose is already gone. Refresh and look again.");
  }
  if (stops.length) return { docs, stops };

  const rules = Object.entries(REMOVED) as [Key, Rule][];
  const seen = { people: new Set<string>(), visits: new Set<string>(), links: new Set<string>() };
  const fresh = (all: Set<string>, done: Set<string>) => { const next = [...all].filter((x) => !done.has(x)); next.forEach((x) => done.add(x)); return next; };
  // A visit found by its person leads to its payments, those to their refunds. Three looks reach the end of every chain.
  for (let look = 0; look < 6; look++) {
    const who = fresh(people, seen.people), which = fresh(visits, seen.visits), other = fresh(links, seen.links);
    if (!who.length && !which.length && !other.length) break;
    const found = await Promise.all(rules.map(async ([key, rule]) => ({
      key, rule,
      snaps: (await Promise.all([
        ...(rule.person ?? []).map((f) => ask(name(key), f, who)),
        ...(rule.link ?? []).map((f) => ask(name(key), f, [...which, ...other])),
        rule.byId === "person" ? read(name(key), who) : rule.byId === "visit" ? read(name(key), which) : [],
      ])).flat(),
    })));
    for (const { key, rule, snaps } of found) for (const s of snaps) if (take(s, rule)) {
      if (key === "bookings" || key === "jobs") { visits.add(s.id); if (s.get("bookingId")) visits.add(String(s.get("bookingId"))); }
      if (key === "payments" || key === "carListings" || key === "pickupRequests" || key === "memberships") links.add(s.id);
    }
    for (const s of await ask(BAY_RESERVATIONS, "bookingId", which)) take(s, { what: "Bay times" });
    for (const s of [...(await ask("referralCodes", "customerId", who)), ...(await ask("referralRedemptions", "friendId", who)), ...(await ask("referralRedemptions", "bookingId", which))]) take(s, { what: "Invites" });
  }
  // What hangs below a record goes with it: a car's protection, a club plan's washes, a quote's steps.
  const parents = [...docs.values()].filter(({ snap }) => ["vehicles", "memberships", "jobs", "jobPerformedWork", "serviceQuoteJourneys"].includes(snap.ref.parent.id));
  for (const some of chunks(parents, 25)) await Promise.all(some.map(async (p) => { for (const col of await p.snap.ref.listCollections()) for (const d of (await col.get()).docs) take(d, { what: p.what }); }));

  // A removed paper gives its number back, so the customer can add it again.
  const papers = [...docs.values()].filter(({ snap }) => snap.ref.parent.id === name("papers")).map(({ snap }) => snap.id);
  for (const s of await ask(PAPER_LOCKS, "paperId", papers)) take(s, { what: "Copies", copy: true });

  const shared = await Promise.all(SHARED.flatMap((k) => [ask(name(k), "customerId", [...people]), ask(name(k), "jobId", [...visits])]));
  if (shared.flat().some((d) => mine(d.data()))) stops.push("One of these is a visit with several services on one bill. Those cannot be removed here.");
  if ([...docs.values()].some(({ snap }) => snap.ref.parent.id === name("refundRequests") && MOVING.includes(String(snap.get("status"))))) stops.push("A refund is still on its way. Try again when it is done.");
  return { docs, stops };
}

/** What the owner sees before anything goes. The key changes when any of these records changes. */
export function planOf(found: Found): RemovalPlan {
  const kept = [...found.docs.entries()].filter(([, d]) => !d.copy).sort(([a], [b]) => a.localeCompare(b));
  const by = new Map<string, number>();
  for (const [, d] of kept) by.set(d.what, (by.get(d.what) ?? 0) + 1);
  const money = { onlinePaise: 0, counterPaise: 0, returnedPaise: 0 };
  for (const [path, { snap }] of kept) if (path.startsWith("payments/")) {
    const amount = Number(snap.get("amount") ?? 0), back = Number(snap.get("refundAmount") ?? 0);
    if (!["completed", "partially_refunded", "refunded"].includes(String(snap.get("status")))) continue;
    if (snap.get("razorpayPaymentId")) money.onlinePaise += amount; else money.counterPaise += amount;
    money.returnedPaise += back;
  }
  const key = createHash("sha256").update(kept.map(([p, d]) => `${p}@${d.snap.updateTime?.valueOf() ?? ""}`).join("\n")).digest("hex");
  return { key, records: kept.length, counts: [...by].map(([what, n]) => ({ what, n })).sort((a, b) => b.n - a.n), ...money, stops: found.stops, removalId: null };
}

const LAST = "customers";
/** Copies and deletes, a few hundred at a time. The people go last, so an unfinished run is still in the list. */
export async function removeRecords(db: Firestore, removalId: string, tenantId: string, found: Found): Promise<void> {
  const at = new Date().toISOString();
  const all = [...found.docs.entries()].sort(([a], [b]) => Number(a.startsWith(`${LAST}/`)) - Number(b.startsWith(`${LAST}/`)) || a.localeCompare(b));
  for (const some of chunks(all, 200)) {
    const batch = db.batch();
    for (const [path, { snap, copy }] of some) {
      if (!copy) batch.set(db.collection(COLLECTIONS.cleanupSnapshots()).doc(`${removalId}_${createHash("sha256").update(path).digest("hex").slice(0, 24)}`), { kind: "test_record", removalId, tenantId, path, data: snap.data()!, createdAt: at });
      if (copy) batch.delete(snap.ref); else batch.delete(snap.ref, { lastUpdateTime: snap.updateTime! });
    }
    await batch.commit();
  }
}

/** Puts every copied record back where it stood. Alerts stay away, or old ones would ring the customer's phone again. */
export async function putBack(db: Firestore, removalId: string, tenantId: string): Promise<number> {
  const copies = (await db.collection(COLLECTIONS.cleanupSnapshots()).where("removalId", "==", removalId).get()).docs.filter((d) => d.get("tenantId") === tenantId && d.get("kind") === "test_record");
  const rows = copies.filter((d) => !String(d.get("path")).startsWith("notifications/"));
  let n = 0;
  for (const some of chunks(rows, 200)) {
    const now = await db.getAll(...some.map((d) => db.doc(String(d.get("path")))));
    const batch = db.batch();
    // A record made again since then is newer than the copy, so it stays.
    some.forEach((d, i) => { if (!now[i]!.exists) { batch.create(db.doc(String(d.get("path"))), d.get("data") as DocumentData); n += 1; } });
    await batch.commit();
  }
  return n;
}
