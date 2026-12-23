import { z } from "zod";
import { STORE_DEPARTMENTS, STORE_MAX_LINES, STORE_MAX_QTY, STORE_REFUND_REASONS } from "@autodeck/core";

const id = z.string().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/);

const qty = z.number().int().min(1).max(STORE_MAX_QTY);
const lines = z.array(z.object({ productId: id, variantId: id, quantity: qty }).strict()).min(1).max(STORE_MAX_LINES);
// A retry with the same key gives the same result instead of a second sale, refund or exchange.
const clientKey = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/);
// How the money was taken. Amounts always come from the server's records.
const payment = z.object({ method: z.enum(["cash", "upi_manual", "bank_transfer"]), reference: z.string().trim().max(60).optional() }).strict();
// SKU or barcode as printed: letters, digits and a few marks.
const code = z.string().trim().max(40).regex(/^[A-Za-z0-9._/-]*$/, "Use letters, digits, dot, dash or slash.");

// Customer: place a store order. Only ids and quantities; prices come from the server.
export const placeStoreOrderSchema = z.object({
  lines,
  fulfilment: z.enum(["collect", "deliver"]),
  address: z.string().trim().min(8).max(300).optional(),
  fittingDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().trim().max(300).optional(),
  // Wrap it as a gift, with this note.
  giftNote: z.string().trim().min(1).max(200).optional(),
  clientKey,
}).strict().superRefine((d, ctx) => {
  if (d.fulfilment === "deliver" && !d.address) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["address"], message: "Add a delivery address." });
});

export const storeOrderIdSchema = z.object({ orderId: id }).strict();

// Staff: list every store item with stock (no input).
export const listStoreProductsSchema = z.object({}).strict();

// Staff: move an order to its next step, or take its payment, or both at once.
export const updateStoreOrderSchema = z.object({
  orderId: id,
  status: z.enum(["packed", "ready", "out_for_delivery", "completed", "cancelled"]).optional(),
  payment: payment.optional(),
  reason: z.string().trim().max(300).optional(),
}).strict().refine((d) => d.status !== undefined || d.payment !== undefined, { message: "Nothing to change." });

// Staff: say which visit fits the part in this order. Null removes the link.
export const linkStoreOrderToJobSchema = z.object({ orderId: id, jobId: id.nullable() }).strict();

// Admin: sell at the counter.
export const createCounterSaleSchema = z.object({
  lines,
  customerId: id.optional(),
  buyerName: z.string().trim().max(80).optional(),
  buyerPhone: z.string().trim().regex(/^\+?[0-9 ]{10,15}$/).optional(),
  discountPaise: z.number().int().min(0).max(100_000_000).optional(),
  discountReason: z.string().trim().min(3).max(200).optional(),
  payment: payment.optional(),
  clientKey,
}).strict().superRefine((d, ctx) => {
  if (d.discountPaise && !d.discountReason) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["discountReason"], message: "Say why the price is lower." });
});

// Admin: swap an unused item for others of the same price or more.
export const exchangeStoreItemSchema = z.object({
  orderId: id, productId: id, variantId: id, quantity: qty,
  unused: z.literal(true),
  lines,
  payment: payment.optional(),
  clientKey,
}).strict();

// Admin: give money back for a faulty or wrong item, or for a paid order that was not supplied.
export const refundStoreOrderSchema = z.object({
  orderId: id,
  reason: z.enum(STORE_REFUND_REASONS),
  note: z.string().trim().min(3).max(300),
  // Which items. Not used when the order was not supplied: all of it goes back.
  lines: lines.optional(),
  clientKey,
}).strict().superRefine((d, ctx) => {
  if (d.reason !== "not_supplied" && !d.lines) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["lines"], message: "Choose the item." });
});

// Admin: add or edit a store item. Prices are integer paise. Stock is counted in Stock; only a new size or colour takes a first count here.
export const saveStoreProductSchema = z.object({
  productId: id.optional(),
  name: z.string().trim().min(2).max(80),
  department: z.enum(STORE_DEPARTMENTS),
  blurb: z.string().trim().max(300),
  pricePaise: z.number().int().min(100).max(10_000_000),
  active: z.boolean(),
  variants: z.array(z.object({
    id, label: z.string().trim().min(1).max(40), openingStock: z.number().int().min(0).max(100_000).optional(), sku: code.optional(), barcode: code.optional(),
  }).strict()).min(1).max(20),
  limitedCount: z.number().int().min(1).max(100_000).optional(),
  fittedAtStudio: z.boolean().optional(),
  facts: z.array(z.object({ label: z.string().trim().min(1).max(30), value: z.string().trim().min(1).max(60) }).strict()).max(6).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
}).strict();

// Admin: open or close the store and set the delivery charge.
export const saveStoreSettingsSchema = z.object({
  open: z.boolean(),
  deliveryPaise: z.number().int().min(0).max(100_000),
}).strict();
