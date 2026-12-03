// Free garage inspection request (owner flow, 3 Dec 2026). The customer asks for a free inspection of a
// garage service priced by quote, for a day and a rough time. It is a plan only: no slot, bay, price or work.
// When the car arrives, staff check it in to the waiting area, where the quote is made.
import type { Service } from "./types";
import { servicePlacement } from "./catalogue-display";

export const INSPECTION_WINDOWS = ["morning", "afternoon", "evening"] as const;
export type InspectionWindow = (typeof INSPECTION_WINDOWS)[number];
export const INSPECTION_WINDOW_LABEL: Record<InspectionWindow, string> = {
  morning: "Morning (10 am - 1 pm)",
  afternoon: "Afternoon (1 pm - 5 pm)",
  evening: "Evening (5 pm - 8 pm)",
};
/** How many days ahead a customer can plan an inspection (today included). */
export const INSPECTION_DAYS_AHEAD = 14;
export const INSPECTION_PROBLEM_MAX = 500;

export type InspectionRequestStatus = "expected" | "arrived" | "withdrawn" | "closed";
export const INSPECTION_STATUS_LABEL: Record<InspectionRequestStatus, string> = {
  expected: "Expected",
  arrived: "Car arrived",
  withdrawn: "Cancelled by customer",
  closed: "Closed by studio",
};

/** What the customer and the studio read. Server-written only. */
export type InspectionRequestRead = {
  id: string;
  studioId: string;
  customerId: string;
  vehicleId: string;
  serviceId: string;
  serviceName: string;
  customerName: string | null;
  customerPhone: string | null;
  vehicleLabel: string;
  day: string; // YYYY-MM-DD, studio time
  window: InspectionWindow;
  problem: string;
  status: InspectionRequestStatus;
  jobId: string | null;
  note: string | null; // studio note when closed
  version: number;
  createdAt: string;
  updatedAt: string;
};

/** A garage service priced by quote: the customer books a free inspection instead of a slot. */
export function canBookFreeInspection(
  s: Pick<Service, "id" | "name" | "category" | "description" | "customerMenu" | "priceOnRequest" | "active" | "catalogueEntryKind">,
): boolean {
  return (
    s.active === true &&
    s.priceOnRequest === true &&
    s.catalogueEntryKind !== "enquiry" &&
    !s.customerMenu?.bookingMode &&
    servicePlacement(s)?.home === "garage"
  );
}

/** The days a customer may pick, from the studio's today (YYYY-MM-DD). */
export function inspectionDays(today: string, count = INSPECTION_DAYS_AHEAD): string[] {
  const start = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10));
}
