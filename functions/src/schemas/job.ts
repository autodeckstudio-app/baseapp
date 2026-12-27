import { z } from "zod";
import { PRICE_EDIT_MAX_PAISE } from "../lib/job-price-override.js";

const vehicleCategoryEnum = z.enum([
  "hatchback",
  "sedan",
  "suv",
  "luxury",
  "commercial",
  "van",
]);

export const createWalkinJobSchema = z.object({
  serviceId: z.string().min(1),
  vehicleId: z.string().min(1),
  vehicleCategory: vehicleCategoryEnum,
  bayId: z.string().min(1).optional(),
  // Quote-priced work only: the car waits in the waiting area with no bay until its quote is approved.
  waitingArea: z.literal(true).optional(),
  customerId: z.string().min(1),
  studioId: z.string().min(1),
  notes: z.string().max(500).optional(),
}).strict().refine((d) => (d.bayId === undefined) === (d.waitingArea === true), { message: "Choose a bay or the waiting area, not both." });

export const standbyBookingSchema = z.object({
  jobId: z.string().min(1),
  action: z.enum(["enqueue", "admit"]),
  bayId: z.string().min(1).optional(),
}).strict();

// Staff-declared ACTUAL protection events performed on the job, recorded at
// delivery. Purchasing a protection service is not performing it, so nothing
// here is inferred from the catalog: no declaration, no lifecycle effect, and
// no record is superseded or removed unless a declared event names it. No
// arbitrary count cap - performed work must never be dropped by a limit.
const installSpec = {
  kind: z.enum(["ceramic", "ppc", "pps", "ppf"]),
  coverage: z.enum(["full_body", "full_front", "high_impact"]),
  brand: z.string().trim().min(1).max(80).nullable().optional(),
  warrantyYears: z.number().int().min(0).max(30).nullable().optional(),
};
// Targeted events carry expectedRevision: the revision of the record the
// staff member was looking at when they declared the work. The delivery
// fails closed if the record has moved on since (a stale read must never
// become a lifecycle write), so callers must read the current record before
// declaring. Legacy records without a revision field are revision 0.
const expectedRevision = { expectedRevision: z.number().int().min(0) };
export const protectionWorkEventSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("install"), ...installSpec }).strict(),
  z.object({ action: z.literal("replace"), targetProtectionId: z.string().min(1), ...expectedRevision, ...installSpec }).strict(),
  z.object({ action: z.literal("remove"), targetProtectionId: z.string().min(1), ...expectedRevision }).strict(),
]);

export const advanceJobStatusSchema = z.object({
  expectedStatus:z.enum(["PENDING_VEHICLE","VEHICLE_RECEIVED","STANDBY","IN_PROGRESS","QUALITY_CHECK","READY_FOR_DELIVERY","DELIVERED","CANCELLED"]),
  expectedUpdatedAt:z.string().min(1).max(128),
  operationId:z.string().min(1).max(240).regex(/^[^/]+$/),
  jobId: z.string().min(1),
  rework: z.boolean().optional(),
  notes: z.string().max(500).optional(),
  /** Only an app opened before Dec 2026 still sends this. The car's history now comes from the job itself. */
  protectionWork: z.array(protectionWorkEventSchema).optional(),
  /** Handover only: old film or coating that was taken off and not replaced by the same kind. */
  takenOff: z.array(z.object({ targetProtectionId: z.string().min(1).max(120), ...expectedRevision }).strict()).min(1).max(10).optional(),
  recordedWorkRevision: z.number().int().positive().optional(),
  visitHandoverId: z.string().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/).optional(),
}).strict();

export const cancelWalkinJobSchema = z.object({
  jobId: z.string().min(1),
  reason: z.string().trim().min(3).max(300),
}).strict();

export const cancelStartedJobSchema = z.object({
  jobId: z.string().min(1),
  reason: z.string().trim().min(3).max(300),
  /** What they pay for the work done and the product used. Left out or 0: nothing, and all money goes back. */
  payPaise: z.number().int().min(0).max(1_000_000_000).optional(),
}).strict();

/** Let a customer take the car now and pay later, or take that back before the car leaves. */
export const setPayLaterSchema = z.object({
  jobId: z.string().min(1),
  allow: z.boolean(),
  note: z.string().trim().max(300).nullish(),
}).strict();

export const getStudioJobsSchema = z.object({
  studioId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD").optional(),
}).strict();

export const assignBaySchema = z.object({
  jobId: z.string().min(1),
  bayId: z.string().min(1),
  reason: z.string().max(500).optional(),
}).strict();

export type CreateWalkinJobInput = z.infer<typeof createWalkinJobSchema>;
export type AdvanceJobStatusInput = z.infer<typeof advanceJobStatusSchema>;
export type GetStudioJobsInput = z.infer<typeof getStudioJobsSchema>;
export type AssignBayInput = z.infer<typeof assignBaySchema>;

export const saveJobFinalChecksSchema = z.object({
  jobId: z.string().min(1).max(120),
  tick: z.array(z.string().min(1).max(60)).max(60).default([]),
  untick: z.array(z.string().min(1).max(60)).max(60).default([]),
}).strict();
export type SaveJobFinalChecksInput = z.infer<typeof saveJobFinalChecksSchema>;

/** Ticks on the job card, a part still on its way, and what was really fitted. One call per tap. */
const stepId = z.string().min(3).max(200).regex(/^(booked-\d{1,3}|extra-[A-Za-z0-9_-]{1,120}):[a-z0-9-]{1,40}$/);
export const saveJobWorkSchema = z.object({
  jobId: z.string().min(1).max(120),
  tick: z.array(stepId).max(200).default([]),
  untick: z.array(stepId).max(200).default([]),
  /** A part that has not come yet. An empty note takes the waiting mark off. */
  waiting: z.object({ step: stepId, note: z.string().trim().max(80) }).strict().optional(),
  fitted: z.object({
    lineId: z.string().min(1).max(130),
    name: z.string().trim().min(2).max(120),
    area: z.enum(["full_body", "full_front", "high_impact"]),
    /** The record on this car that was taken off first. Same kind and same area only. Left out: the server takes the one on record. */
    replaces: z.object({ id: z.string().min(1).max(120), revision: z.number().int().min(0) }).strict().nullable().optional(),
    /** The number printed on the roll or bottle, when there is one. */
    roll: z.string().trim().max(60).optional(),
  }).strict().optional(),
}).strict().refine((d) => d.tick.length + d.untick.length > 0 || d.waiting !== undefined || d.fitted !== undefined, { message: "Nothing to save." });
export type SaveJobWorkInput = z.infer<typeof saveJobWorkSchema>;

/** How long one film or coating is covered. Null unit: this product has no warranty period. Office only. */
export const setWarrantyTermSchema = z.object({
  jobId: z.string().min(1).max(120),
  lineId: z.string().min(1).max(130),
  value: z.number().int().min(1).max(50).nullable(),
  unit: z.enum(["months", "years", "lifetime"]).nullable(),
}).strict().refine((d) => (d.unit === "months" || d.unit === "years") === (d.value !== null), { message: "Say how many." });

// The car's condition on a visit: one arrival record (km, marks already there, photo) and one photo when it is ready.
// Photo paths come from issueCarPhotoUploadUrl for the same job.
export const issueCarPhotoUploadUrlSchema = z.object({
  jobId: z.string().min(1).max(120),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
}).strict();
const photoPath = z.string().min(1).max(300);
export const saveCarArrivalSchema = z.object({
  jobId: z.string().min(1).max(120),
  odometer: z.number().int().min(0).max(2_000_000).nullable(),
  damage: z.string().trim().min(2).max(500).nullable(),
  photo: photoPath.nullable(),
}).strict();
export const saveCarReadyPhotoSchema = z.object({ jobId: z.string().min(1).max(120), photo: photoPath }).strict();

// Office-only: record a service that was done in the past and issue its invoice. The amount is typed for this entry only.
export const createPastServiceSchema = z.object({
  customerId: z.string().min(1),
  vehicleId: z.string().min(1),
  serviceId: z.string().min(1),
  studioId: z.string().min(1),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amountPaise: z.number().int().min(0).max(100_000_000),
  method: z.enum(["cash", "upi_manual", "bank_transfer", "unpaid"]),
  manualReference: z.string().trim().max(100).nullish(),
  note: z.string().trim().max(300).nullish(),
}).strict();

// Swap the main service on one job before work, payment or invoice. The client
// never sends a total, a duration or a service name: only the typed main-line
// price (optional), checked against the same bounds as a price edit.
export const changeJobServiceSchema = z.object({
  jobId: z.string().min(1),
  serviceId: z.string().min(1),
  pricePaise: z.number().int().min(0).max(PRICE_EDIT_MAX_PAISE).optional(),
  reason: z.string().trim().min(3).max(500),
  expectedUpdatedAt: z.string().min(1).max(128),
}).strict();

// Who has the car. Null gives it back to the floor. `expected` is who the caller saw, so two people cannot take one car.
export const assignJobSchema = z.object({ jobId: z.string().min(1).max(128), employeeId: z.string().min(1).max(128).nullable(), expected: z.string().max(128).nullable() }).strict();
