import { z } from "zod";
import { PRICE_EDIT_MAX_PAISE } from "../lib/job-price-override.js";

const paise = z.number().int().min(0).max(PRICE_EDIT_MAX_PAISE);
export const setJobPricesSchema = z.object({
  jobId: z.string().min(1),
  mainPaise: paise.optional(),
  addOns: z.array(z.object({ id: z.string().min(1), pricePaise: paise }).strict()).max(20).optional(),
  extras: z.array(z.object({ approvalId: z.string().min(1), unitPaise: paise }).strict()).max(40).optional(),
  reason: z.string().trim().min(3).max(500).optional(),
}).strict();
