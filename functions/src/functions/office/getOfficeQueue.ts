import { onCall } from "firebase-functions/v2/https";
import { getFirestore, type Query } from "firebase-admin/firestore";
import { COLLECTIONS, COLLECTION_GROUPS } from "@autodeck/database";
import { FIRST_STUDIO_ID } from "@autodeck/core";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { getOfficeQueueSchema, type OfficeQueue } from "../../schemas/office.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { storeReleaseEnabled } from "../../lib/release-gates.js";

/** How many rows to read when a count needs an in-memory filter. Waiting work stays small. */
const SCAN = 500;

/** A price-on-request booking the office has not priced yet. */
export function quoteWaiting(b: { priceOnRequest?: unknown; quoteStatus?: unknown; status?: unknown }): boolean {
  if (b.priceOnRequest !== true) return false;
  if (["CANCELLED", "COMPLETED", "EXPIRED", "DELIVERED", "NO_SHOW"].includes(String(b.status))) return false;
  return b.quoteStatus === undefined || b.quoteStatus === null || b.quoteStatus === "requested";
}

/** A missed booking still waiting for the office's keep-or-refund decision. */
export function noShowWaiting(b: { status?: unknown; missedAt?: unknown; noShowResolution?: unknown }): boolean {
  return b.status === "CANCELLED" && !!b.missedAt && !b.noShowResolution;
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

  const [listingsToApprove, buyerInterest, rescheduleRequests, quoteRequests, pickupRequests, storeOrdersToPack, clubPaymentsWaiting, lowReviewsUnanswered, staffDocuments, refundsSecondAdmin, noShowsToResolve, protections, visitPricesToWrite, visitPricesUnanswered, carsToList, quotesToBook, leaving] = await Promise.all([
    count(col(COLLECTIONS.carListings()).where("status", "==", "pending")),
    count(col(COLLECTIONS.carLeads()).where("status", "==", "new")),
    count(col(COLLECTIONS.bookings()).where("rescheduleRequest.status", "==", "pending")),
    // Two places ask for a price: the service-quote desk (needs a first or a revised quote)
    // and older price-on-request bookings the office has not priced yet.
    Promise.all([
      count(col("serviceQuoteJourneys").where("phase", "==", "requested")),
      count(col("serviceQuoteJourneys").where("phase", "==", "inspection_completed")),
      scan(col(COLLECTIONS.bookings()).where("priceOnRequest", "==", true), quoteWaiting),
    ]).then(([a, b, c]) => a + b + c),
    count(col(COLLECTIONS.pickupRequests()).where("status", "==", "REQUESTED")),
    storeReleaseEnabled() ? count(col(COLLECTIONS.storeOrders()).where("status", "==", "placed")) : 0,
    count(col(COLLECTIONS.memberships()).where("status", "==", "pending")),
    scan(col(COLLECTIONS.reviews()).where("rating", "in", [1, 2, 3]), lowReviewWaiting),
    count(col(COLLECTIONS.staffDocuments()).where("status", "==", "submitted")),
    count(col(COLLECTIONS.refundRequests()).where("status", "==", "awaiting_second_approval")),
    // Only the last 120 days, so an old pile of cancelled bookings never pushes a fresh no-show out of the scan.
    // A start date reads the existing ascending index; newest-first would need another one.
    scan(col(COLLECTIONS.bookings()).where("studioId", "==", FIRST_STUDIO_ID).where("status", "==", "CANCELLED").where("scheduledAt", ">=", new Date(Date.now() - 120 * 86_400_000).toISOString()), noShowWaiting),
    // Customer-added protections wait as "unverified" under each car (collection-group index).
    (async () => {
      const q = db.collectionGroup(COLLECTION_GROUPS.protections).where("tenantId", "==", tenantId).where("status", "==", "unverified");
      const [n, firstFew] = await Promise.all([count(q), q.limit(20).get()]);
      const ids = [...new Set(firstFew.docs.map((d) => d.ref.parent.parent?.id).filter((id): id is string => !!id))].slice(0, 5);
      return { n, ids };
    })(),
    count(col(COLLECTIONS.visitIntakes()).where("status", "==", "draft")),
    scan(col(COLLECTIONS.visitIntakes()).where("status", "==", "offered"), (i) => visitPriceWaiting(i, Date.now())),
    count(col(COLLECTIONS.carRequests()).where("status", "==", "new")),
    count(col(COLLECTIONS.serviceQuoteJourneys()).where("phase", "==", "accepted")),
    // The customer can cancel for 7 days, so that is when a call from the office can still help.
    col(COLLECTIONS.accountDeletionRequests()).where("status", "==", "REQUESTED").limit(SCAN).get().then((s) => s.docs.filter((d) => String(d.get("cancelUntil") ?? "") > new Date().toISOString()).map((d) => String(d.get("customerId") ?? d.id))),
  ]);
  return { quotesToBook, accountsLeaving: leaving.length, accountsLeavingIds: leaving.slice(0, 5), carsToList, listingsToApprove, buyerInterest, rescheduleRequests, quoteRequests, visitPricesToWrite, visitPricesUnanswered, pickupRequests, storeOrdersToPack, clubPaymentsWaiting, lowReviewsUnanswered, staffDocuments, refundsSecondAdmin, noShowsToResolve, protectionsToCheck: protections.n, protectionVehicleIds: protections.ids };
});
