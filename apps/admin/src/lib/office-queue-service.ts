"use client";

import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

/** Mirrors officeQueueSchema in functions/src/schemas/office.ts. */
export type OfficeQueue = {
  /** Counts the server could not read this time; they arrive as zero. */
  failed: string[];
  listingsToApprove: number;
  /** Cars whose time on sale is over. */
  listingsOver: number;
  /** Customers saved twice, with the same email or mobile. */
  savedTwice: number;
  buyerInterest: number;
  rescheduleRequests: number;
  quoteRequests: number;
  /** Cars and colours typed by hand, to add to the shared list. */
  carsToList: number;
  /** Several services in one visit: prices to write, and prices not answered yet. */
  visitPricesToWrite: number;
  visitPricesUnanswered: number;
  /** Said yes to a price, no time booked yet. */
  quotesToBook: number;
  /** Asked to delete their account in the last 7 days, while they can still change their mind. */
  accountsLeaving: number;
  accountsLeavingIds: string[];
  pickupRequests: number;
  storeOrdersToPack: number;
  /** Orders for a car: products to order (or late), and cars whose product is here without a time. */
  ordersToDo: number;
  ordersHere: number;
  /** Customers without the app who still have to hear something. */
  customersToTell: number;
  /** Film and coatings to buy for the shelf. */
  stockLow: number;
  clubPaymentsWaiting: number;
  lowReviewsUnanswered: number;
  staffDocuments: number;
  /** Days off and extra time the team asked for. */
  staffAsks: number;
  /** Did not come; the booking is kept until they pick a new time. */
  waitingForTime: number;
  refundsSecondAdmin: number;
  /** A customer took a service off a paid booking: the refund waits for a yes. */
  serviceRefunds: number;
  noShowsToResolve: number;
  /** Papers of cars that are still here. */
  pendingPapers: number;
  protectionsToCheck: number;
  /** Up to 5 cars with a protection to check; the first one opens from Today. */
  protectionVehicleIds: string[];
};

const WORDS: Partial<Record<string, string>> = { listingsToApprove: "Cars to sell", listingsOver: "Cars to sell", savedTwice: "Customers saved twice", staffAsks: "Team requests", buyerInterest: "Buyers", rescheduleRequests: "Time changes", quoteRequests: "Price requests", carsToList: "New car names", ordersToDo: "Orders", stockLow: "Stock", customersToTell: "Customers to tell", visitPricesToWrite: "Visit prices", visitPricesUnanswered: "Visit prices", quotesToBook: "Prices agreed", accountsLeaving: "Accounts leaving", pickupRequests: "Pickups", storeOrdersToPack: "Store orders", clubPaymentsWaiting: "Club payments", lowReviewsUnanswered: "Low ratings", staffDocuments: "Staff documents", refundsSecondAdmin: "Refunds", serviceRefunds: "Refunds", noShowsToResolve: "Missed bookings", pendingPapers: "Papers", protectionsToCheck: "Protections" };
export const QUEUE_NAMES: readonly string[] = ["Customer requests", ...Object.values(WORDS).filter((w): w is string => !!w)];
export const queueMissed = (q: OfficeQueue): string[] => [...new Set((q.failed ?? []).map((k) => WORDS[k] ?? "Customer requests"))];

/** Every customer or staff request waiting on the office (one server call). */
export async function getOfficeQueue(): Promise<OfficeQueue> {
  const res = await httpsCallable<Record<string, never>, OfficeQueue>(functions, "getOfficeQueue")({});
  return res.data;
}
