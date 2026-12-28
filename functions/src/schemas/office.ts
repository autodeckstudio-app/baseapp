import { z } from "zod";

const monthString = z.string().regex(/^\d{4}-\d{2}$/, "Must be YYYY-MM");

export const getOfficeDashboardSchema = z.object({
  studioId: z.string().min(1),
}).strict();

export const getOfficeReportSchema = z.object({
  studioId: z.string().min(1),
  month: monthString,
}).strict();

export const getMonthBillsSchema = z.object({
  studioId: z.string().min(1),
  month: monthString,
}).strict();

export const getAccountantMoneySchema = z.object({
  studioId: z.string().min(1),
  month: monthString,
}).strict();

// Two-way app messages between a customer and the office.
export const sendOfficeMessageSchema = z.object({ text: z.string().trim().min(2).max(500) }).strict();
export const getMyMessagesSchema = z.object({}).strict();
export const listOfficeMessagesSchema = z.object({ customerId: z.string().min(1).max(128).optional() }).strict();
export const markOfficeMessagesReadSchema = z.object({ customerId: z.string().min(1).max(128) }).strict();

// Floor staff: the customer's message thread, opened from a car's job. The job decides which customer.
const jobRef = z.string().min(1).max(128).regex(/^[^/]+$/);
export const getFloorThreadSchema = z.object({ jobId: jobRef }).strict();
export const messageCustomerFromFloorSchema = z.object({ jobId: jobRef, text: z.string().trim().min(2).max(500) }).strict();

// Admin Today "Needs you": how many customer and staff requests are waiting for the office.
export const getOfficeQueueSchema = z.object({}).strict();

export const officeQueueSchema = z.object({
  /** Counts that could not be read this time, by their name below. They read zero, so the office must be told. */
  failed: z.array(z.string()),
  listingsToApprove: z.number().int().nonnegative(),
  /** Cars whose time on sale is over: buyers no longer see them. */
  listingsOver: z.number().int().nonnegative(),
  /** Customers saved twice, with the same email or mobile. */
  savedTwice: z.number().int().nonnegative(),
  buyerInterest: z.number().int().nonnegative(),
  rescheduleRequests: z.number().int().nonnegative(),
  quoteRequests: z.number().int().nonnegative(),
  /** Several services in one visit: prices the office still has to write, and prices the customer has not answered. */
  carsToList: z.number().int().nonnegative(),
  visitPricesToWrite: z.number().int().nonnegative(),
  visitPricesUnanswered: z.number().int().nonnegative(),
  /** Quotes the customer said yes to with no time booked, and accounts asked to be deleted that can still change their mind. */
  quotesToBook: z.number().int().nonnegative(),
  accountsLeaving: z.number().int().nonnegative(),
  accountsLeavingIds: z.array(z.string()).max(5),
  pickupRequests: z.number().int().nonnegative(),
  storeOrdersToPack: z.number().int().nonnegative(),
  clubPaymentsWaiting: z.number().int().nonnegative(),
  lowReviewsUnanswered: z.number().int().nonnegative(),
  staffDocuments: z.number().int().nonnegative(),
  /** Extra time and days off asked for by the team. */
  staffAsks: z.number().int().nonnegative(),
  /** The car did not come and the booking is kept: the customer has not picked a new time yet. */
  waitingForTime: z.number().int().nonnegative(),
  /** Products to order, or late, or not available; products here whose customer has not picked a time; products running low. */
  /** Customers without the app who still have to hear something. */
  customersToTell: z.number().int().nonnegative(),
  ordersToDo: z.number().int().nonnegative(),
  ordersHere: z.number().int().nonnegative(),
  stockLow: z.number().int().nonnegative(),
  refundsSecondAdmin: z.number().int().nonnegative(),
  /** A customer took a service off a paid booking: the refund waits for a yes. */
  serviceRefunds: z.number().int().nonnegative(),
  noShowsToResolve: z.number().int().nonnegative(),
  /** Papers customers sent for a car that is still here. */
  pendingPapers: z.number().int().nonnegative(),
  /** Customer-added protections (PPF, ceramic...) not checked yet, and up to 5 of their cars to open. */
  protectionsToCheck: z.number().int().nonnegative(),
  protectionVehicleIds: z.array(z.string()).max(5),
}).strict();
export type OfficeQueue = z.infer<typeof officeQueueSchema>;

// The office is done with one "check by hand" notice.
export const clearStaffAlertSchema = z.object({ alertId: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/) }).strict();
