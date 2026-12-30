import { z } from "zod";
import { CAR_PAINTS, STAFF_SEGMENTS } from "@autodeck/core";

export const getCarListSchema = z.object({}).strict();
export const getCarRequestsSchema = z.object({}).strict();

const sizeKey = z.string().refine((k) => STAFF_SEGMENTS.some((s) => s.key === k), "Choose the size.");
/** The office's answer: add it (with the right spelling) or say it is not needed. */
export const decideCarRequestSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("ignore"), id: z.string().min(1).max(300) }).strict(),
  z.object({ decision: z.literal("add_car"), id: z.string().min(1).max(300), make: z.string().trim().min(1).max(50), model: z.string().trim().min(1).max(100), sizeKey }).strict(),
  z.object({ decision: z.literal("add_picture"), id: z.string().min(1).max(300) }).strict(),
  z.object({ decision: z.literal("add_colour"), id: z.string().min(1).max(300), colour: z.string().trim().min(1).max(50), paint: z.enum(CAR_PAINTS) }).strict(),
]);
