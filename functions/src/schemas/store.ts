import { z } from "zod";
import { STORE_DEPARTMENTS, STORE_MAX_LINES, STORE_MAX_QTY } from "@autodeck/core";

const id = z.string().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/);

// Customer: place a store order. Only ids and quantities; prices come from the server.
export const placeStoreOrderSchema = z.object({
  lines: z.array(z.object({ productId: id, variantId: id, quantity: z.number().int().min(1).max(STORE_MAX_QTY) }).strict()).min(1).max(STORE_MAX_LINES),
  fulfilment: z.enum(["collect", "deliver"]),
  address: z.string().trim().min(8).max(300).optional(),
  fittingDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().trim().max(300).optional(),
  // A retry with the same key returns the same order instead of a second one.
  clientKey: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
}).strict().superRefine((d, ctx) => {
  if (d.fulfilment === "deliver" && !d.address) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["address"], message: "Add a delivery address." });
});

export const storeOrderIdSchema = z.object({ orderId: id }).strict();

// Staff: list every store item with stock (no input).
export const listStoreProductsSchema = z.object({}).strict();

// Staff: move an order to its next step, or mark it paid.
export const updateStoreOrderSchema = z.object({
  orderId: id,
  status: z.enum(["packed", "ready", "out_for_delivery", "completed", "cancelled"]).optional(),
  paid: z.literal(true).optional(),
  reason: z.string().trim().max(300).optional(),
}).strict().refine((d) => d.status !== undefined || d.paid !== undefined, { message: "Nothing to change." });

// Admin: add or edit a store item. Prices are integer paise.
export const saveStoreProductSchema = z.object({
  productId: id.optional(),
  name: z.string().trim().min(2).max(80),
  department: z.enum(STORE_DEPARTMENTS),
  blurb: z.string().trim().max(300),
  pricePaise: z.number().int().min(100).max(10_000_000),
  active: z.boolean(),
  variants: z.array(z.object({ id, label: z.string().trim().min(1).max(40), stock: z.number().int().min(0).max(100_000) }).strict()).min(1).max(20),
  fittedAtStudio: z.boolean().optional(),
  facts: z.array(z.object({ label: z.string().trim().min(1).max(30), value: z.string().trim().min(1).max(60) }).strict()).max(6).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
}).strict();

// Admin: open or close the store and set the delivery charge.
export const saveStoreSettingsSchema = z.object({
  open: z.boolean(),
  deliveryPaise: z.number().int().min(0).max(100_000),
}).strict();
