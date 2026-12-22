import { customerServiceName } from "@autodeck/core";
import { z } from "zod";

const vehicleCategoryEnum = z.enum([
  "hatchback",
  "sedan",
  "suv",
  "luxury",
  "commercial",
  "van",
]);

const serviceCategoryEnum = z.enum([
  "ppf",
  "ceramic",
  "washing",
  "coating",
  "inspection",
  "tinting",
  "garage",
  "modifications",
  "pickup",
  "other",
]);
const coverageLevelEnum = z.enum(["high_impact", "full_front", "full_body"]);

const bayTypeEnum = z.enum(["wash", "protection", "general"]);
const warrantyDurationUnitEnum = z.enum(["days", "months", "years", "lifetime"]);

export const vehicleCategoryPricingSchema = z.object({
  vehicleCategory: vehicleCategoryEnum,
  additionalPricePaise: z.number().int().min(0, "Price must be non-negative paise"),
  additionalMinutes: z.number().int().min(0),
}).strict();

export const createServiceSchema = z.object({
  name: z.string().min(1).max(100).trim().refine(name => customerServiceName(name) === name, "Keep internal ratings out of the public service name"),
  internalRating: z.enum(["A", "B", "C", "D"]).nullable().optional(),
  category: serviceCategoryEnum,
  brand: z.string().max(100).trim().nullable(),
  description: z.string().min(1).max(2000).trim(),
  basePrice: z.number().int().min(0, "Base price must be a non-negative integer (paise)"),
  currency: z.string().length(3).optional(),
  // Cap raised from 1440 (1 day) to 20160 (2 weeks) in Phase 4: the real
  // AutoModz PPF catalogue includes genuine multi-day jobs (up to 4320 min /
  // 3 days — LLumar Valor). NOTE: raising this only makes the duration
  // storable; the customer-facing availability/slot-generation engine
  // (generateDaySlots in lib/availability.ts) still requires a job to fit
  // within a single day's operating-hours window, so multi-day services
  // currently show zero bookable slots online — see Phase 4 HANDOFF. Walk-in
  // registration is unaffected (its bay-conflict check is duration-agnostic).
  estimatedDurationMinutes: z.number().int().min(1).max(20160),
  warrantyLabel: z.string().max(200).trim().nullable(),
  careTips: z.array(z.string().min(1).max(200).trim()).max(12).optional(),
  // Optional: existing callers (e.g. the current admin catalogue form) don't
  // send these yet — omitted means unconfigured (null), never guessed.
  warrantyDurationValue: z.number().int().min(1).nullable().optional(),
  warrantyDurationUnit: warrantyDurationUnitEnum.nullable().optional(),
  vehicleCategoryPricing: z.array(vehicleCategoryPricingSchema).max(6).optional(),
  requiredBayType: bayTypeEnum.optional(),
  membershipWashEligible: z.boolean().optional(),
  // Duplicate-wash prompt flags, set per service by Admin. Absent = false. Never derived from category or name,
  // and never a resource or duration: preparation is staff-managed outside the application.
  standaloneExteriorWash: z.boolean().optional(),
  includesExteriorWash: z.boolean().optional(),
  priceOnRequest: z.boolean().optional(),
  coverageLevel: coverageLevelEnum.nullable().optional(),
  priceFrom: z.boolean().optional(),
  displayOrder: z.number().int().min(0).optional(),
  imageUrl: z.string().url().max(2000).nullable().optional(),
}).strict();

export const updateServiceSchema = z.object({
  serviceId: z.string().min(1),
  name: createServiceSchema.shape.name.optional(),
  internalRating: createServiceSchema.shape.internalRating,
  category: serviceCategoryEnum.optional(),
  brand: z.string().max(100).trim().nullable().optional(),
  description: z.string().min(1).max(2000).trim().optional(),
  basePrice: z.number().int().min(0).optional(),
  currency: z.string().length(3).optional(),
  estimatedDurationMinutes: z.number().int().min(1).max(20160).optional(),
  warrantyLabel: z.string().max(200).trim().nullable().optional(),
  careTips: z.array(z.string().min(1).max(200).trim()).max(12).optional(),
  warrantyDurationValue: z.number().int().min(1).nullable().optional(),
  warrantyDurationUnit: warrantyDurationUnitEnum.nullable().optional(),
  vehicleCategoryPricing: z.array(vehicleCategoryPricingSchema).max(6).optional(),
  requiredBayType: bayTypeEnum.optional(),
  membershipWashEligible: z.boolean().optional(),
  standaloneExteriorWash: z.boolean().optional(),
  includesExteriorWash: z.boolean().optional(),
  priceOnRequest: z.boolean().optional(),
  coverageLevel: coverageLevelEnum.nullable().optional(),
  priceFrom: z.boolean().optional(),
  displayOrder: z.number().int().min(0).optional(),
  imageUrl: z.string().url().max(2000).nullable().optional(),
}).strict();

export const setServiceActiveSchema = z.object({
  serviceId: z.string().min(1),
  active: z.boolean(),
}).strict();

export const getServiceCatalogueSchema = z.object({
  customerPublication: z.boolean().optional(),
  staffPublication: z.boolean().optional(),
  includeInactive: z.boolean().optional(),
  category: serviceCategoryEnum.optional(),
  // Optional: when set, the response carries server-computed display totals for this car size,
  // so list tiles price in one round trip instead of one calculateServicePrice call per service.
  vehicleCategory: vehicleCategoryEnum.optional(),
}).strict();

export const calculatePriceSchema = z.object({
  serviceId: z.string().min(1),
  vehicleCategory: vehicleCategoryEnum,
  /** More services in the same booking (same limit as createBooking); priced with createBooking's own rules. */
  extraServiceIds: z.array(z.string().min(1)).max(4).optional(),
  /** The booking studio: its tax and currency are used, exactly as createBooking does. */
  studioId: z.string().min(1).optional(),
}).strict();

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
export type SetServiceActiveInput = z.infer<typeof setServiceActiveSchema>;
export type GetServiceCatalogueInput = z.infer<typeof getServiceCatalogueSchema>;
export type CalculatePriceInput = z.infer<typeof calculatePriceSchema>;

// getServiceNames: the display name of each service a customer's own booking refers to, including
// services later taken off the menu. Names only: no price, rating, notes or status.
export const getServiceNamesSchema = z.object({ ids: z.array(z.string().min(1).max(200)).min(1).max(50) }).strict();
export const getServiceNamesResponseSchema = z.object({ names: z.record(z.string(), z.string()) }).strict();
export type GetServiceNamesResponse = z.infer<typeof getServiceNamesResponseSchema>;
