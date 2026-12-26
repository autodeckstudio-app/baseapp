import { z } from "zod";

const id = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD");
const paise = z.number().int().nonnegative().safe();

/** A booking without a time: half is paid, we order the product, and the customer picks a time once it is here. */
export const orderProductSchema = z.object({
  serviceId: id,
  extraServiceIds: z.array(id).max(4).optional(),
  vehicleId: id,
  vehicleCategory: z.enum(["hatchback", "sedan", "suv", "luxury", "commercial", "van"]),
  studioId: id,
  idempotencyKey: z.string().min(1).max(128),
  notes: z.string().max(500).optional(),
  /** What the person saw. Any other price stops the order. */
  expectedTotalPaise: paise,
  expectedPayNowPaise: paise,
  rulesVersion: z.number().int().min(0),
  /** A price we sent and the customer accepted. */
  quote: z.object({ id, revision: z.number().int().positive(), termsVersion: z.string().min(1).max(120) }).strict().optional(),
  /** At the counter: the customer, and how the half was paid. Staff take cash, the Office also UPI. */
  counter: z.object({ customerId: id, method: z.enum(["cash", "upi_manual"]) }).strict().optional(),
}).strict();
export type OrderProductInput = z.infer<typeof orderProductSchema>;

/** One step on one product of an order. Every step tells the customer. */
export const updateProductOrderSchema = z.object({
  bookingId: id,
  serviceId: id,
  /** problem: it arrived damaged, wrong or half, and comes again on another day. */
  step: z.enum(["ordered", "new_day", "received", "unavailable", "problem"]),
  expectedDate: day.optional(),
}).strict().refine((v) => !["new_day", "problem"].includes(v.step) || v.expectedDate, { message: "Choose the new day.", path: ["expectedDate"] });

/** The customer changed their car after ordering: the same order, for another of their cars. */
export const moveOrderCarSchema = z.object({ bookingId: id, step: z.literal("car"), vehicleId: id }).strict();

export const ordersDeskSchema = z.object({}).strict();

export const saveProductStockSchema = z.discriminatedUnion("do", [
  /** Only what is sent changes. The first save starts the count. */
  z.object({
    do: z.literal("save"), serviceId: id, cars: z.number().int().min(0).max(500).optional(), tellMeAt: z.number().int().min(0).max(100).optional(),
    vendorId: id.nullable().optional(), costPaise: paise.max(100_000_000).nullable().optional(), lastDate: day.nullable().optional(),
  }).strict(),
  z.object({ do: z.literal("ordered"), serviceId: id, cars: z.number().int().min(1).max(500), expectedDate: day.optional() }).strict(),
  z.object({ do: z.literal("received"), serviceId: id, cars: z.number().int().min(1).max(500) }).strict(),
  /** Not counted any more: customers see no stock line, and it is booked like any other work. */
  z.object({ do: z.literal("stop"), serviceId: id }).strict(),
]);

export const saveVendorSchema = z.object({
  vendorId: id.optional(),
  name: z.string().trim().min(1).max(80),
  phone: z.string().regex(/^\+?[0-9]{10,14}$/, "Enter the phone number with digits only.").nullable(),
  brands: z.array(z.string().trim().min(1).max(60)).max(30),
  usualDays: z.number().int().min(1).max(90).nullable(),
  active: z.boolean(),
}).strict();
