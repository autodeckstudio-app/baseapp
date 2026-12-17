import { z } from "zod";

const id = z.string().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/);

// Customer: read the share link state for one of their cars.
export const carReportVehicleSchema = z.object({ vehicleId: id }).strict();

// Customer: turn sharing on (or change "show prices"), or stop sharing.
export const setCarReportLinkSchema = z.object({
  vehicleId: id,
  share: z.boolean(),
  showPrices: z.boolean(),
}).strict();

// Anyone with the link: open the report. The token is 43 url-safe characters (32 random bytes).
export const getCarReportSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{32,64}$/) }).strict();
