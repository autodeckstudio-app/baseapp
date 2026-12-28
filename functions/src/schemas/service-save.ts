import { z } from "zod";
import { cataloguePayloadSchema } from "../lib/catalogue-draft.js";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
/** Office saves one service or a few at once, and lets go of changes that waited from before. Everything saved is live at once. */
export const saveServicesSchema = z.object({
  items: z.array(z.object({ serviceId: id.nullable(), expectedUpdatedAt: z.string().min(1).nullable(), payload: cataloguePayloadSchema }).strict()).max(80),
  removeDrafts: z.array(id).max(100),
}).strict().refine((v) => v.items.length + v.removeDrafts.length > 0, "Nothing to save.");
export type SaveServicesInput = z.infer<typeof saveServicesSchema>;
