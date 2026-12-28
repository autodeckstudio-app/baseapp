import { it, expect, beforeAll, afterEach, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { getOfficeQueue } from "../../functions/office/getOfficeQueue.js";

const db = getFirestore();
beforeAll(() => { if (!process.env["FIRESTORE_EMULATOR_HOST"] || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw new Error("demo emulator required"); });

afterEach(() => vi.unstubAllEnvs());

let n = 0;
const as = (role: string, tenantId: string) => ({ uid: `oq-${role}-${n++}`, token: { role, tenantId, studioId: null } });
const call = (data: unknown, a: ReturnType<typeof as>) =>
  (getOfficeQueue as unknown as { run: (r: never) => Promise<unknown> }).run({ data, auth: a, rawRequest: { headers: {}, ip: `10.1.0.${n++ % 250}` } } as never) as Promise<Record<string, number>>;

it("counts every request that waits on the office, and nothing that is already handled", async () => {
  const t = `oq-t-${Date.now()}`;
  const other = `${t}-other`;
  const put = (c: string, id: string, d: object, tenantId = t) => db.collection(c).doc(`${t}-${id}`).set({ tenantId, ...d });
  const at = new Date().toISOString();
  await Promise.all([
    put("carListings", "l1", { status: "pending" }), put("carListings", "l2", { status: "live" }), put("carListings", "l3", { status: "live", expiresAt: "2026-01-01T00:00:00.000Z" }),
    put("carLeads", "d1", { status: "new" }), put("carLeads", "d2", { status: "contacted" }),
    put("bookings", "r1", { studioId: "studio-ahmedabad", status: "CONFIRMED", scheduledAt: at, rescheduleRequest: { status: "pending" } }),
    put("bookings", "r2", { studioId: "studio-ahmedabad", status: "CONFIRMED", scheduledAt: at, rescheduleRequest: { status: "approved" } }),
    put("bookings", "q1", { studioId: "studio-ahmedabad", status: "REQUESTED", scheduledAt: at, priceOnRequest: true }),
    put("bookings", "q2", { studioId: "studio-ahmedabad", status: "CONFIRMED", scheduledAt: at, priceOnRequest: true, quoteStatus: "quoted" }),
    put("bookings", "q3", { studioId: "studio-ahmedabad", status: "CANCELLED", scheduledAt: at, priceOnRequest: true }),
    put("bookings", "n1", { studioId: "studio-ahmedabad", status: "CANCELLED", scheduledAt: at, missedAt: at, advancePaidAt: at }),
    // Nothing paid: nothing to decide.
    put("bookings", "n4", { studioId: "studio-ahmedabad", status: "CANCELLED", scheduledAt: at, missedAt: at }),
    put("bookings", "n2", { studioId: "studio-ahmedabad", status: "CANCELLED", scheduledAt: at, missedAt: at, noShowResolution: "waive" }),
    // Kept without a time counts; one that moved or was cancelled does not.
    put("bookings", "t1", { studioId: "studio-ahmedabad", status: "CONFIRMED", scheduledAt: at, waitingSince: at }), put("bookings", "t2", { studioId: "studio-ahmedabad", status: "CONFIRMED", scheduledAt: at, waitingSince: null }), put("bookings", "t3", { studioId: "studio-ahmedabad", status: "CANCELLED", scheduledAt: at, waitingSince: at }),
    put("bookings", "k1", { studioId: "studio-ahmedabad", status: "CONFIRMED", scheduledAt: at, serviceRefundWaiting: true }), put("bookings", "k2", { studioId: "studio-ahmedabad", status: "CONFIRMED", scheduledAt: at, serviceRefundWaiting: false }),
    put("serviceQuoteJourneys", "j1", { phase: "requested" }), put("serviceQuoteJourneys", "j2", { phase: "offered" }),
    put("visitIntakes", "w1", { status: "draft" }), put("visitIntakes", "w2", { status: "accepted" }), put("visitIntakes", "w3", { status: "offered", lastOfferedAt: at, expiresAt: "2099-01-01T00:00:00Z" }), put("visitIntakes", "w4", { status: "offered", lastOfferedAt: "2026-01-01T00:00:00Z", expiresAt: "2099-01-01T00:00:00Z" }), put("visitIntakes", "w5", { status: "offered", lastOfferedAt: at, expiresAt: "2026-01-01T00:00:00Z" }),
    put("carRequests", "y1", { status: "new" }), put("carRequests", "y2", { status: "added" }),
    put("serviceQuoteJourneys", "j3", { phase: "inspection_completed" }), put("serviceQuoteJourneys", "j4", { phase: "accepted" }), put("serviceQuoteJourneys", "j5", { phase: "visit_booked" }),
    put("accountDeletionRequests", "a1", { status: "REQUESTED", customerId: "c-leaving", cancelUntil: "2099-01-01T00:00:00Z" }), put("accountDeletionRequests", "a2", { status: "REQUESTED", customerId: "c-late", cancelUntil: "2026-01-01T00:00:00Z" }), put("accountDeletionRequests", "a3", { status: "CANCELLED", customerId: "c-stays", cancelUntil: "2099-01-01T00:00:00Z" }),
    put("pickupRequests", "p1", { status: "REQUESTED" }), put("pickupRequests", "p2", { status: "CONFIRMED" }),
    put("storeOrders", "s1", { status: "placed" }), put("storeOrders", "s2", { status: "packed" }),
    put("memberships", "m1", { status: "pending" }), put("memberships", "m2", { status: "active" }),
    put("reviews", "v1", { rating: 2 }), put("reviews", "v2", { rating: 1, officeReply: { text: "Sorry", at } }), put("reviews", "v3", { rating: 5 }),
    put("staffDocuments", "f1", { status: "submitted" }), put("staffDocuments", "f2", { status: "verified" }),
    put("refundRequests", "x1", { status: "awaiting_second_approval" }), put("refundRequests", "x2", { status: "reserved" }),
    // Customer-added protections live under each car; only "unverified" ones wait.
    // A car that was removed leaves its paper and film behind: nobody can check them, so they never count.
    put("vehicles", "car1", {}), put("vehicles", "car9", { deletedAt: at }), db.doc(`vehicles/${t}-car8/protections/pr8`).set({ tenantId: t, status: "unverified", source: "customer" }),
    db.doc(`vehicles/${t}-car1/protections/pr9`).set({ tenantId: t, status: "unverified", source: "customer", lifecycle: "superseded" }),
    put("papers", "e1", { status: "PENDING", vehicleId: `${t}-car1` }), put("papers", "e2", { status: "PENDING", vehicleId: `${t}-car9` }), put("papers", "e3", { status: "PENDING", vehicleId: "never" }), put("papers", "e4", { status: "VERIFIED", vehicleId: `${t}-car1` }),
    db.doc(`vehicles/${t}-car1/protections/pr1`).set({ tenantId: t, status: "unverified", source: "customer" }),
    db.doc(`vehicles/${t}-car1/protections/pr2`).set({ tenantId: t, status: "verified", source: "customer" }),
    db.doc(`vehicles/${t}-car2/protections/pr3`).set({ tenantId: other, status: "unverified", source: "customer" }),
    put("customers", "k1", { phone: "+919800000009", createdAt: at }), put("customers", "k2", { phone: "9800000009", createdAt: at }), put("customers", "k3", { phone: "9800000009", createdAt: at, deletedAt: at }),
    // Another business's waiting work never shows.
    put("carListings", "o1", { status: "pending" }, other), put("storeOrders", "o2", { status: "placed" }, other),
  ]);

  vi.stubEnv("STORE_RELEASE_ENABLED", undefined);
  expect(await call({}, as("admin", t))).toMatchObject({ storeOrdersToPack: 0, pickupRequests: 1 });
  vi.stubEnv("STORE_RELEASE_ENABLED", "true");
  expect(await call({}, as("admin", t))).toEqual({
    failed: [], quotesToBook: 1, ordersToDo: 0, ordersHere: 0, stockLow: 0, customersToTell: 0, accountsLeaving: 1, accountsLeavingIds: ["c-leaving"],
    carsToList: 1, listingsToApprove: 1, listingsOver: 1, savedTwice: 1, buyerInterest: 1, rescheduleRequests: 1, quoteRequests: 3, visitPricesToWrite: 1, visitPricesUnanswered: 2, pickupRequests: 1,
    storeOrdersToPack: 1, clubPaymentsWaiting: 1, lowReviewsUnanswered: 1, staffDocuments: 1, staffAsks: 0, waitingForTime: 1,
    refundsSecondAdmin: 1, serviceRefunds: 1, noShowsToResolve: 1, pendingPapers: 1, protectionsToCheck: 1, protectionVehicleIds: [`${t}-car1`],
  });
});

it("one count that cannot be read is named, and the others still arrive", async () => {
  const t = `oq-f-${Date.now()}`;
  await db.collection("carLeads").doc(`${t}-d`).set({ tenantId: t, status: "new" });
  const real = db.collection.bind(db);
  const spy = vi.spyOn(db, "collection").mockImplementation((name: string) => { if (name === "reviews") throw new Error("The query requires an index"); return real(name); });
  try { expect(await call({}, as("admin", t))).toMatchObject({ failed: ["lowReviewsUnanswered"], lowReviewsUnanswered: 0, buyerInterest: 1 }); } finally { spy.mockRestore(); }
});

it("is for the office only", async () => {
  await expect(call({}, as("studio", "oq-any"))).rejects.toThrow(/not authorized/);
  await expect(call({}, as("customer", "oq-any"))).rejects.toThrow(/not authorized/);
});
