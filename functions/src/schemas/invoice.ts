import { z } from "zod";

export const voidInvoiceSchema = z.object({
  invoiceId: z.string().min(1),
  reason: z.string().min(1).max(500),
}).strict();

// A customer opens their own invoice from a shared link (/invoice/INV-2026-00025). The number alone
// tells the app nothing about which kind of invoice it is, so the server finds it, for that customer only.
export const findMyInvoiceSchema = z.object({
  invoiceNumber: z.string().trim().toUpperCase().regex(/^INV-\d{4}-\d{5,}$/),
}).strict();
export type FindMyInvoiceRequest = z.infer<typeof findMyInvoiceSchema>;

export const findMyInvoiceResponseSchema = z.object({
  kind: z.enum(["job", "visit"]),
  invoiceId: z.string().min(1),
}).strict();
export type FindMyInvoiceResponse = z.infer<typeof findMyInvoiceResponseSchema>;
