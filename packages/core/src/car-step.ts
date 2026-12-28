// Today in one line: which car to do now, and what comes after it. Pure, so the order can be tested.
import type { ServiceJob } from "./types/job.js";
import { formatSpan, GOES_TODAY, quoteBlocksWork, visitTiming, type VisitQuoteStatus } from "./visit-timing.js";
import { isOutside } from "./car-stay.js";
import { isKeptOutside, startsWord } from "./early-drop.js";
import { jobTimeProgress } from "./job-progress.js";

export type CarStep = "come" | "price" | "office" | "ok" | "leave" | "bay" | "start" | "work" | "dry" | "final" | "give" | "done";

/** The car waits on its price, or on going home after a free check. No work and no bay yet. */
export const isPricing = (step: CarStep): boolean => step === "price" || step === "office" || step === "ok" || step === "leave";

/** The step a car is on, in the floor's own order. A quote that is not approved comes before any bay or work. */
export function carStep(job: Pick<ServiceJob, "status" | "bayReleasedAt" | "bayReleasedBy" | "droppedOffAt" | "priceStage">, quote?: VisitQuoteStatus): CarStep {
  if (job.status === "DELIVERED" || job.status === "CANCELLED") return "done";
  if (job.status === "PENDING_VEHICLE") return isKeptOutside(job) ? "bay" : "come";
  if (job.status === "READY_FOR_DELIVERY") return "give";
  if (job.status === "STANDBY" && job.priceStage) return job.priceStage === "office" ? "office" : job.priceStage === "customer" ? "ok" : "leave";
  if (quoteBlocksWork(quote)) return quote === "requested" ? "price" : "ok";
  if (job.status === "IN_PROGRESS" && isOutside(job)) return "dry";
  return job.status === "STANDBY" ? "bay" : job.status === "VEHICLE_RECEIVED" ? "start" : job.status === "QUALITY_CHECK" ? "final" : "work";
}

/** Where the car is now, as a full line above the bar. */
export const STEP_NOW: Record<CarStep, string> = {
  come: "Not here yet", price: "Price needed", office: "The office is checking the price", leave: "Check is done", ok: "Waiting for customer\u2019s yes", bay: "Waiting for a bay", start: "Car is here",
  work: "Working on it", dry: "Drying outside", final: "Final check", give: "Ready to give back", done: "Handed over",
};
/** What to do next, short enough for a list row. */
export const STEP_TODO: Record<CarStep, string> = {
  come: "Coming in", price: "Write the price", office: "The office has the price", leave: "Check done, car can go", ok: "Customer is deciding", bay: "Put in a bay", start: "Start work",
  work: "Working", dry: "Drying outside", final: "Final check", give: "Give back", done: "Gone",
};
/** The one black button that opens the car. */
export const STEP_BUTTON: Record<CarStep, string> = {
  come: "Car is here", price: "Write the price", office: "See the price", leave: "Open", ok: "See the price", bay: "Put in a bay", start: "Start work",
  work: "Work done", dry: "Final check", final: "Car is ready", give: "Give car back", done: "Open",
};

const ORDER: CarStep[] = ["give", "final", "work", "price", "start", "bay", "leave", "dry", "come", "office", "ok", "done"];
const TRACK: CarStep[] = ["come", "price", "office", "ok", "leave", "bay", "start", "work", "dry", "final", "give", "done"];

export interface TodayCar { job: ServiceJob; step: CarStep; late: boolean; /** Short time note: "40 min left", "20 min late". */ note: string; /** 0 to 1 along the visit. */ progress: number }

const clock = (iso: string | null | undefined) => {
  const d = new Date(iso ?? "");
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).replace(/\s?(am|pm)$/i, "");
};

export function todayCar(job: ServiceJob, quote: VisitQuoteStatus, now: number): TodayCar {
  const step = carStep(job, quote);
  const timing = visitTiming({ ...job, quoteStatus: quote }, now);
  // Late from the first full minute; until then the car is simply due.
  const over = timing.phase === "overrun" && step !== "give";
  const late = over && timing.minutes >= 1;
  const since = clock(job.standbyArrivedAt ?? job.createdAt);
  const note = step === "done" ? ""
    : isKeptOutside(job) && !late ? startsWord(job, now)
    : late && isOutside(job) ? timing.label
    : timing.phase === "drying" ? timing.label
    : late ? `${formatSpan(timing.minutes)} late`
    : over && step === "work" ? "Due now"
    : step === "come" ? clock(job.scheduledAt)
    : step === "give" ? (timing.minutes > 0 ? `Ready ${formatSpan(timing.minutes)}` : "Ready now")
    : isPricing(step) || step === "bay" ? (since ? `Since ${since}` : "Waiting")
    : timing.phase === "running" ? (timing.minutes >= 1 ? `${formatSpan(timing.minutes)} left` : "Due now") : "";
  const at = TRACK.indexOf(step);
  const inside = step === "work" ? (jobTimeProgress(job, now)?.fraction ?? 0.5) * 0.9 : 0.4;
  return { job, step, late, note, progress: step === "done" ? 1 : (at + inside) / (TRACK.length - 1) };
}

/** A car that dries needs nobody until the day it goes home; that day it needs its final check. */
const rank = (c: TodayCar) => ORDER.indexOf(c.step === "dry" && c.note === GOES_TODAY ? "final" : c.step);

/** Late cars first, then the car closest to going home. Cars still to come are left to "Coming in", unless nothing else is here. */
export function todayOrder(cars: TodayCar[]): { now: TodayCar | null; next: TodayCar[] } {
  const open = cars.filter((c) => c.step !== "done").sort((a, b) =>
    Number(b.late) - Number(a.late) || rank(a) - rank(b) || Date.parse(a.job.estimatedEndAt) - Date.parse(b.job.estimatedEndAt) || a.job.id.localeCompare(b.job.id));
  const [now, ...rest] = open;
  return { now: now ?? null, next: rest.filter((c) => c.step !== "come") };
}
