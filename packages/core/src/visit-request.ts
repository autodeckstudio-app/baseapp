// Book a visit (owner flow, 3 Dec 2026). The customer picks one or more services, a day and a time window and
// brings the car in. It is a plan only: no slot, bay, price or work. Garage work priced by quote is a free
// inspection. When the car arrives, staff check it in and the usual walk-in or visit estimate takes over.
import type { OperatingHours, Service } from "./types";

export const VISIT_WINDOWS = ["morning", "afternoon", "evening"] as const;
export type VisitWindow = (typeof VISIT_WINDOWS)[number];
export const VISIT_WINDOW_HOURS: Record<VisitWindow, { start: string; end: string }> = {
  morning: { start: "10:00", end: "13:00" },
  afternoon: { start: "13:00", end: "17:00" },
  evening: { start: "17:00", end: "20:00" },
};
export const VISIT_WINDOW_LABEL: Record<VisitWindow, string> = {
  morning: "Morning, 10 am to 1 pm",
  afternoon: "Afternoon, 1 pm to 5 pm",
  evening: "Evening, 5 pm to 8 pm",
};
/** Cars the studio expects in one window. Full windows are not offered. */
export const VISIT_WINDOW_CAP = 4;
/** How many days ahead a customer can plan a visit (today included). */
export const VISIT_DAYS_AHEAD = 14;
export const VISIT_PROBLEM_MAX = 500;
export const VISIT_SERVICES_MAX = 10;

export type VisitRequestStatus = "expected" | "arrived" | "withdrawn" | "no_show";
export const VISIT_STATUS_LABEL: Record<VisitRequestStatus, string> = {
  expected: "Expected",
  arrived: "Car arrived",
  withdrawn: "Cancelled",
  no_show: "Did not come",
};

/** What the customer and the studio read. Server-written only. */
export type VisitRequestRead = {
  id: string;
  studioId: string;
  customerId: string;
  vehicleId: string;
  lines: { serviceId: string; name: string; inspection: boolean }[];
  customerName: string | null;
  customerPhone: string | null;
  vehicleLabel: string;
  day: string; // YYYY-MM-DD, studio time
  window: VisitWindow;
  problem: string;
  /** One photo of the problem from the customer: a storage path, read through getPrivateFileUrl. */
  photo?: string | null;
  status: VisitRequestStatus;
  /** Studio lists only, for a car that came: false until its work or its price is saved, so it is never forgotten at the door. */
  started?: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
};

/** The car is here but nothing has been saved for it yet. */
export const visitNotStarted = (v: Pick<VisitRequestRead, "status" | "started">): boolean => v.status === "arrived" && v.started === false;

type Bookable = Pick<Service, "active" | "catalogueEntryKind" | "customerMenu">;
/** Any active service a customer can bring the car in for. */
export function canPlanVisit(s: Bookable): boolean {
  return s.active === true && s.catalogueEntryKind !== "enquiry" && !s.customerMenu?.bookingMode;
}
/** Work priced by quote: the visit starts with a free inspection. */
export function isFreeInspection(s: Bookable & Pick<Service, "priceOnRequest">): boolean {
  return canPlanVisit(s) && s.priceOnRequest === true;
}

/** The days a customer may pick, from the studio's today (YYYY-MM-DD). */
export function visitDays(today: string, count = VISIT_DAYS_AHEAD): string[] {
  const start = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10));
}

const minutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

export type VisitWindowIssue = "bad_day" | "too_far" | "past" | "holiday" | "closed" | "full";
/**
 * Why a window cannot be booked, or null. Same rule on the server and in the app.
 * `today` and `nowTime` are the studio's local date and HH:mm. A window is open when it overlaps opening
 * hours, and today's window stays open until its end, so a car can still come in that afternoon.
 */
export function visitWindowIssue(input: {
  day: string;
  window: VisitWindow;
  today: string;
  nowTime: string;
  operatingHours: OperatingHours[];
  holidays: string[];
  booked?: number;
  cap?: number;
}): VisitWindowIssue | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day) || !Number.isFinite(Date.parse(`${input.day}T00:00:00Z`))) return "bad_day";
  if (!visitDays(input.today).includes(input.day)) return input.day < input.today ? "past" : "too_far";
  const w = VISIT_WINDOW_HOURS[input.window];
  if (input.day === input.today && minutes(input.nowTime) >= minutes(w.end)) return "past";
  if (input.holidays.includes(input.day)) return "holiday";
  const dow = new Date(`${input.day}T12:00:00Z`).getUTCDay();
  const hours = input.operatingHours.find((h) => h.dayOfWeek === dow);
  if (!hours || hours.closed) return "closed";
  if (minutes(hours.open) >= minutes(w.end) || minutes(hours.close) <= minutes(w.start)) return "closed";
  if ((input.booked ?? 0) >= (input.cap ?? VISIT_WINDOW_CAP)) return "full";
  return null;
}

export const VISIT_WINDOW_ISSUE_TEXT: Record<VisitWindowIssue, string> = {
  bad_day: "Choose a day.",
  too_far: `Choose a day in the next ${VISIT_DAYS_AHEAD} days.`,
  past: "That time has passed. Choose a later window.",
  holiday: "The studio is closed that day.",
  closed: "The studio is closed at that time.",
  full: "That window is full. Choose another.",
};
