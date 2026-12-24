"use client";

import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

/** Mirrors officeQueueSchema in functions/src/schemas/office.ts. */
export type OfficeQueue = {
  listingsToApprove: number;
  buyerInterest: number;
  rescheduleRequests: number;
  quoteRequests: number;
  /** Cars and colours typed by hand, to add to the shared list. */
  carsToList: number;
  /** Several services in one visit: prices to write, and prices not answered yet. */
  visitPricesToWrite: number;
  visitPricesUnanswered: number;
  pickupRequests: number;
  storeOrdersToPack: number;
  clubPaymentsWaiting: number;
  lowReviewsUnanswered: number;
  staffDocuments: number;
  refundsSecondAdmin: number;
  noShowsToResolve: number;
  protectionsToCheck: number;
  /** Up to 5 cars with a protection to check; the first one opens from Today. */
  protectionVehicleIds: string[];
};

/** Every customer or staff request waiting on the office (one server call). */
export async function getOfficeQueue(): Promise<OfficeQueue> {
  const res = await httpsCallable<Record<string, never>, OfficeQueue>(functions, "getOfficeQueue")({});
  return res.data;
}
