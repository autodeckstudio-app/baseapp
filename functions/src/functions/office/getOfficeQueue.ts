import { logger } from "firebase-functions/v2";
import { onCall } from "firebase-functions/v2/https";
import { getFirestore, type Query } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { FIRST_STUDIO_ID, listingStatusNow, noShowNeedsDecision, orderHasNoTime, orderIsLate, priceEnded, runningLow, samePeople, recordOf, type Booking, type CarListing, type Customer, type QuoteJourney, type ProductStock } from "@autodeck/core";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { getOfficeQueueSchema, type OfficeQueue } from "../../schemas/office.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { wordsToSend } from "../../lib/customer-words.js";
import { waitingFilms, waitingPapers } from "../../lib/waiting-records.js";
import { storeReleaseEnabled } from "../../lib/release-gates.js";

/** How many rows to read when a count needs an in-memory filter. Waiting work stays small. */
const SCAN = 500;

/** A price-on-request booking the office has not priced yet. A car here for a free check is counted by its quote. */
export function quoteWaiting(b: { priceOnRequest?: unknown; quoteStatus?: unknown; status?: unknown; inspectionQuoteId?: unknown }): boolean {
  if (b.priceOnRequest !== true || b.inspectionQuoteId) return false;
  if (["CANCELLED", "COMPLETED", "EXPIRED", "DELIVERED", "NO_SHOW"].includes(String(b.status))) return false;
  return b.quoteStatus === undefined || b.quoteStatus === null || b.quoteStatus === "requested";
}

/** A rating of 3 or less with no office reply yet. */
export function lowReviewWaiting(r: { rating?: unknown; officeReply?: unknown }): boolean {
  return typeof r.rating === "number" && r.rating <= 3 && !(r.officeReply as { text?: unknown } | undefined)?.text;
}

/** A price for a whole visit that the customer has left for two hours, or that ran out. */
export function visitPriceWaiting(i: { lastOfferedAt?: unknown; expiresAt?: unknown }, now: number): boolean {
  const sent = Date.parse(String(i.lastOfferedAt)), ends = Date.parse(String(i.expiresAt));
  return !(now - sent < 2 * 3600_000) || ends <= now;
}

// Admin-only read. One call that counts every customer or staff request that is waiting on
// the office, so Today's "Needs you" can show each of them. Before this, a customer could
// ask for something (a listing, a reschedule, a quote, a pickup) and nothing told the office.
export const getOfficeQueue = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<OfficeQueue> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  validate(getOfficeQueueSchema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "office.queue");

  const db = getFirestore();
  const tenantId = user.claims.tenantId;
  const col = (name: string) => db.collection(name).where("tenantId", "==", tenantId);
  const count = async (q: Query) => (await q.count().get()).data().count;
  const scan = async (q: Query, keep: (d: Record<string, unknown>) => boolean) =>
    (await q.limit(SCAN).get()).docs.filter((d) => keep(d.data())).length;

  // One count that cannot be read is reported by name and shown as zero; the others still arrive.
  const failed: string[] = [];
  const or = async <T>(name: string, none: T, read: () => Promise<T>): Promise<T> => {
    try { return await read(); } catch (e) { failed.push(name); logger.error("Office count failed", { name, error: e instanceof Error ? e.message : String(e) }); return none; }
  };

  const [listingsToApprove, listingsOver, savedTwice, buyerInterest, rescheduleRequests, quoteRequests, pickupRequests, storeOrdersToPack, clubPaymentsWaiting, lowReviewsUnanswered, staffDocuments, staffAsks, waitingForTime, openOrders, stockLow, customersToTell, refundsSecondAdmin, serviceRefunds, noShowsToResolve, films, pendingPapers, visitPricesToWrite, visitPricesUnanswered, carsToList, quotesToBook, leaving] = await Promise.all([
    or("listingsToApprove", 0, () => count(col(COLLECTIONS.carListings()).where("status", "==", "pending"))),
    or("listingsOver", 0, () => scan(col(COLLECTIONS.carListings()).where("status", "in", ["live", "reserved"]), (l) => listingStatusNow(l as unknown as CarListing, Date.now()) === "expired")),
    or("savedTwice", 0, async () => samePeople((await col(COLLECTIONS.customers()).select("email", "phone", "authUid", "appSince", "createdAt", "deletedAt", "notSameAs").get()).docs.map((d) => recordOf<Customer>(d))).length),
    or("buyerInterest", 0, () => count(col(COLLECTIONS.carLeads()).where("status", "==", "new"))),
    or("rescheduleRequests", 0, () => count(col(COLLECTIONS.bookings()).where("rescheduleRequest.status", "==", "pending"))),
    // Two places ask for a price: the service-quote desk (needs a first or a revised quote)
    // and older price-on-request bookings the office has not priced yet.
    or("quoteRequests", 0, () => Promise.all([
      count(col("serviceQuoteJourneys").where("phase", "==", "requested")),
      count(col("serviceQuoteJourneys").where("phase", "==", "inspection_completed")),
      scan(col(COLLECTIONS.bookings()).where("priceOnRequest", "==", true), quoteWaiting),
    ]).then(([a, b, c]) => a + b + c)),
    or("pickupRequests", 0, () => count(col(COLLECTIONS.pickupRequests()).where("status", "==", "REQUESTED"))),
    or("storeOrdersToPack", 0, async () => (storeReleaseEnabled() ? count(col(COLLECTIONS.storeOrders()).where("status", "==", "placed")) : 0)),
    or("clubPaymentsWaiting", 0, () => count(col(COLLECTIONS.memberships()).where("status", "==", "pending"))),
    or("lowReviewsUnanswered", 0, () => scan(col(COLLECTIONS.reviews()).where("rating", "in", [1, 2, 3]), lowReviewWaiting)),
    or("staffDocuments", 0, () => count(col(COLLECTIONS.staffDocuments()).where("status", "==", "submitted"))),
    or("staffAsks", 0, () => Promise.all([count(col(COLLECTIONS.attendance()).where("overtime.status", "==", "asked")), count(col(COLLECTIONS.staffLeave()).where("status", "==", "asked"))]).then(([a, b]) => a + b)),
    // Kept bookings are few, and reading by that one field needs no new index.
    or("waitingForTime", 0, () => scan(db.collection(COLLECTIONS.bookings()).where("waitingSince", ">", ""), (b) => b["tenantId"] === tenantId && b["status"] === "CONFIRMED" && !orderHasNoTime(b as unknown as Booking))),
    or("ordersToDo", { ordersToDo: 0, ordersHere: 0 }, async () => {
      const open = (await db.collection(COLLECTIONS.bookings()).where("order.step", "in", ["to_order", "ordered", "unavailable", "here"]).limit(SCAN).get()).docs.map((d) => d.data() as Booking).filter((b) => b.tenantId === tenantId && b.status === "CONFIRMED" && b.order);
      const here = open.filter((b) => b.order?.step === "here").length;
      return { ordersHere: here, ordersToDo: open.filter((b) => b.order?.items.some((i) => i.state === "to_order" || i.state === "unavailable" || orderIsLate(i, Date.now()))).length };
    }),
    or("stockLow", 0, () => scan(col(COLLECTIONS.productStock()), (s) => runningLow(s as unknown as ProductStock))),
    or("customersToTell", 0, async () => (await wordsToSend(db, tenantId)).length),
    or("refundsSecondAdmin", 0, () => count(col(COLLECTIONS.refundRequests()).where("status", "==", "awaiting_second_approval"))),
    or("serviceRefunds", 0, () => count(col(COLLECTIONS.bookings()).where("serviceRefundWaiting", "==", true))),
    // Only the last 120 days, so an old pile of cancelled bookings never pushes a fresh no-show out of the scan.
    // A start date reads the existing ascending index; newest-first would need another one.
    or("noShowsToResolve", 0, () => scan(col(COLLECTIONS.bookings()).where("studioId", "==", FIRST_STUDIO_ID).where("status", "==", "CANCELLED").where("scheduledAt", ">=", new Date(Date.now() - 120 * 86_400_000).toISOString()), noShowNeedsDecision)),
    // Customer-added protections and papers count only while their car is here: without it nobody can finish them.
    or("protectionsToCheck", [] as string[], async () => (await waitingFilms(db, tenantId)).filter((f) => f.car).map((f) => f.vehicleId)),
    or("pendingPapers", 0, async () => (await waitingPapers(db, tenantId)).filter((x) => x.car).length),
    or("visitPricesToWrite", 0, () => count(col(COLLECTIONS.visitIntakes()).where("status", "==", "draft"))),
    or("visitPricesUnanswered", 0, () => scan(col(COLLECTIONS.visitIntakes()).where("status", "==", "offered"), (i) => visitPriceWaiting(i, Date.now()))),
    or("carsToList", 0, () => count(col(COLLECTIONS.carRequests()).where("status", "==", "new"))),
    or("quotesToBook", 0, () => scan(col(COLLECTIONS.serviceQuoteJourneys()).where("phase", "==", "accepted"), (q) => !priceEnded(q as unknown as QuoteJourney, Date.now()))),
    // The customer can cancel for 7 days, so that is when a call from the office can still help.
    or("accountsLeaving", [] as string[], () => col(COLLECTIONS.accountDeletionRequests()).where("status", "==", "REQUESTED").limit(SCAN).get().then((s) => s.docs.filter((d) => String(d.get("cancelUntil") ?? "") > new Date().toISOString()).map((d) => String(d.get("customerId") ?? d.id)))),
  ]);
  return { failed, ...openOrders, stockLow, customersToTell, quotesToBook, accountsLeaving: leaving.length, accountsLeavingIds: leaving.slice(0, 5), carsToList, listingsToApprove, listingsOver, savedTwice, buyerInterest, rescheduleRequests, quoteRequests, visitPricesToWrite, visitPricesUnanswered, pickupRequests, storeOrdersToPack, clubPaymentsWaiting, lowReviewsUnanswered, staffDocuments, staffAsks, waitingForTime, refundsSecondAdmin, serviceRefunds, noShowsToResolve, pendingPapers, protectionsToCheck: films.length, protectionVehicleIds: [...new Set(films)].slice(0, 5) };
});
