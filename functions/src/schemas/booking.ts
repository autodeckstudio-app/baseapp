import { z } from "zod";

const vehicleCategoryEnum = z.enum([
  "hatchback",
  "sedan",
  "suv",
  "luxury",
  "commercial",
  "van",
]);

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD").refine(value=>{
 const[year=0,month=0,day=0]=value.split('-').map(Number);const leap=year%4===0&&(year%100!==0||year%400===0);const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];return month>=1&&month<=12&&day>=1&&day<=days[month-1]!;
},"Must be a real calendar date");
const timeStr = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Must be a valid HH:mm time");

export const getAvailabilitySchema = z.object({
  quoteJourneyId: z.string().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/).optional(),
  quoteRevision: z.number().int().positive().optional(),
  quoteTermsVersion: z.string().min(1).max(120).optional(),
  serviceId: z.string().min(1),
  studioId: z.string().min(1),
  startDate: dateStr,
  lookAheadDays: z.number().int().min(1).max(30).optional(),
  /** More services in the same visit; the slot length is the sum. */
  extraServiceIds: z.array(z.string().min(1)).max(4).optional(),
  /** A new time for this booking: its own length counts and the time it holds now is free for it. */
  bookingId: z.string().min(1).max(128).optional(),
}).strict();

export const combinedBookingReviewSchema=z.object({
  version:z.union([z.literal(2),z.literal(3)]),paymentChoice:z.enum(['advance20','full']),expectedTotalPaise:z.number().int().safe().nonnegative(),expectedPayNowPaise:z.number().int().safe().nonnegative(),
  transport:z.object({quoteId:z.string().min(1).max(80),kind:z.enum(['pickup','drop','both']),lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),address:z.string().trim().min(8).max(300),requestedPickupTime:z.string().trim().max(100).optional()}).strict().optional(),
}).strict();
export const createBookingSchema = z.object({
  combinedReview:combinedBookingReviewSchema.optional(),
  quoteJourneyId: z.string().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/).optional(),
  quoteRevision: z.number().int().positive().optional(),
  quoteTermsVersion: z.string().min(1).max(120).optional(),
  serviceId: z.string().min(1),
  /** More services in the same visit (up to 4 on top of serviceId). */
  extraServiceIds: z.array(z.string().min(1)).max(4).optional(),
  vehicleId: z.string().min(1),
  vehicleCategory: vehicleCategoryEnum,
  studioId: z.string().min(1),
  scheduledDate: dateStr,
  scheduledTime: timeStr,
  idempotencyKey: z.string().min(1).max(128),
  notes: z.string().max(500).optional(),
  membershipId: z.string().min(1).optional(),
  /** A gift code that was already claimed by this account; books the gifted wash. */
  giftCode: z.string().min(1).max(32).optional(),
  /** How the customer will pay. online holds the slot for 15 minutes until paid; studio confirms at once. Omitted = studio (older apps). */
  payMode: z.enum(["online", "studio"]).optional(),
  /** Admin only: book this visit for an existing customer. Studio payment only. */
  onBehalfOfCustomerId: z.string().min(1).max(128).optional(),
  /** Capability marker: old clients must refresh before a priced studio advance. */
  advanceFlowVersion: z.literal(1).optional(),
  /** The app showed "not here by closing time, no refund" before this booking. Older apps leave it out and keep the earlier promise. */
  noShowRule: z.literal("all").optional(),
  /** The version of the booking rules the customer read before confirming (booking-rule-set.ts). */
  rulesVersion: z.number().int().min(0).optional(),
}).strict();

export const cancelBookingSchema = z.object({
  customerContext: z.boolean().optional(),
  bookingId: z.string().min(1),
  reason: z.string().min(1).max(500),
}).strict();

/** One service comes off a booking and the rest goes on. preview returns the numbers and writes nothing. */
export const removeBookingServiceSchema = z.object({
  customerContext: z.boolean().optional(),
  bookingId: z.string().min(1).max(128),
  serviceId: z.string().min(1).max(128),
  preview: z.boolean().optional(),
  /** Office only: waive = our side or goodwill, nothing is charged. */
  feeAction: z.enum(["charge", "waive"]).optional(),
  /** The numbers the person saw. If they are different now, nothing happens and they see the new ones. */
  expected: z.object({ feePaise: z.number().int().nonnegative(), refundPaise: z.number().int().nonnegative(), totalPaise: z.number().int().nonnegative() }).strict().optional(),
}).strict().refine((d) => d.preview === true || d.expected !== undefined, { message: "Check the amount first." });

export const approveServiceRefundSchema = z.object({ bookingId: z.string().min(1).max(128), removalId: z.string().min(1).max(64) }).strict();

export const requestAdvancePaymentSchema = z
  .object({
    bookingId: z.string().min(1),
    expectedAdvancePaise: z.number().int().positive().safe().optional(),
  })
  .strict();

export const rescheduleBookingSchema = z.object({
  customerContext: z.boolean().optional(),
  bookingId: z.string().min(1),
  newDate: dateStr,
  newTime: timeStr,
  idempotencyKey: z.string().min(1).max(128),
}).strict();

/** The Office gives a free look at finished work. The customer picks the time. */
export const giveFreeCheckSchema = z.object({
  jobId: z.string().min(1).max(128),
  /** Which service, when the visit had several. */
  serviceId: z.string().min(1).max(128),
  minutes: z.union([z.literal(60), z.literal(120), z.literal(240), z.literal(480)]),
}).strict();

/** Bring it the evening before: "plan" and "undo" are the customer's choice, "here" is the team taking the car in early. */
export const earlyDropSchema = z.object({
  customerContext: z.boolean().optional(),
  bookingId: z.string().min(1).max(128),
  step: z.enum(["plan", "undo", "here"]),
}).strict();

/** The studio cannot take these cars on their day: each is asked for a new time. */
export const askNewTimeSchema = z.object({
  studioId: z.string().min(1),
  bookingIds: z.array(z.string().min(1).max(128)).min(1).max(40),
}).strict();

export const requestBookingRescheduleSchema = z.object({
  customerContext: z.boolean().optional(),
  bookingId: z.string().min(1),
  newDate: dateStr,
  newTime: timeStr,
  note: z.string().max(500).optional(),
  idempotencyKey: z.string().min(1).max(128),
}).strict();

export const decideBookingRescheduleRequestSchema = z.object({
  bookingId: z.string().min(1),
  approve: z.boolean(),
  note: z.string().max(500).optional(),
  idempotencyKey: z.string().min(1).max(128),
}).strict();

export type GetAvailabilityInput = z.infer<typeof getAvailabilitySchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
export type RemoveBookingServiceInput = z.infer<typeof removeBookingServiceSchema>;
export type RescheduleBookingInput = z.infer<typeof rescheduleBookingSchema>;
