import { goesHomeOn, isOutside, type CarStay } from "./car-stay.js";
import type { JobStatus } from "./types/job.js";
// One shared answer to "where is this visit against its planned time?", so Customer, Admin and Studio agree.
// Pure and display only: it never closes, cancels, moves or messages anything. Existing missed-booking handling
// (close-of-day auto-cancel) is unchanged; until it runs, a car that has not arrived keeps showing, never disappears.
// Uses planned dates for timing and recorded status history for collection age. No invented deadline.

export type VisitPhase =
  | "upcoming" // booked, car not due yet
  | "due" // booked, slot has started, car not arrived, planned end not reached
  | "not_arrived" // booked, planned end passed, car never arrived (still open)
  | "running" // car arrived, within planned time
  | "overrun" // car arrived, past planned end
  | "drying" // bay work is done, the car stands outside until the day it goes home
  | "ready" // ready status recorded; handover still open, work truth checked separately
  | "standby" // arrived, waiting for a bay: no reserved window to time against
  | "quote_pending" // arrived, but no work can start until the quote is approved: never late, no planned end
  | "unknown" // still open but the stored times are unreadable: never shown as finished
  | "closed"; // delivered or cancelled: nothing to time

export type VisitTone = "neutral" | "accent" | "warning" | "error" | "success";

export interface VisitTiming {
  phase: VisitPhase;
  /** Short plain label, e.g. "In 2h 10m", "Due now", "Over planned end by 40 min". Empty when closed. */
  label: string;
  tone: VisitTone;
  /** True when staff should look: due, not arrived, overrun, or collection pending. */
  needsAttention: boolean;
  /** Within `soonMinutes` before the slot. Emphasis only. */
  soon: boolean;
  /** Minutes: until start (upcoming), since start (due), since end (not_arrived/overrun), until end (running). */
  minutes: number;
  /** Only on quote_pending: "requested" while the studio prepares the quote, "quoted" while the customer decides. */
  quote?: "requested" | "quoted";
}

/** The booking's quote state, when known. Only "requested" and "quoted" change timing. */
export type VisitQuoteStatus = "requested" | "quoted" | "approved" | "declined" | null | undefined;

/** QA-10: a quote that is not yet approved blocks work, so the planned end means nothing yet. */
export function quoteBlocksWork(quoteStatus: VisitQuoteStatus): quoteStatus is "requested" | "quoted" {
  return quoteStatus === "requested" || quoteStatus === "quoted";
}

export interface VisitTimingOptions {
  /** Emphasise "starting soon" this many minutes before the slot. Review recommendation: 120 (the existing 2 h reminder mark). */
  soonMinutes?: number;
  /** Minutes after slot start before "Due" turns into "Late". Not set means no grace: shown as "Due now" with elapsed time. */
  lateAfterMinutes?: number;
}

export const RECOMMENDED_SOON_MINUTES = 120;


export function formatSpan(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const r = m % 60;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  return r > 0 ? `${h}h ${r}m` : `${h}h`;
}

const studioDay = (ms: number): string => Number.isFinite(ms) ? new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "";
export const GOES_TODAY = "Goes home today";
/** "Sat 26 Dec" */
export const dayWords = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");

/** A recorded status timestamp, never the planned end or an invented collection deadline. */
export function recordedReadyAt(history: readonly {status:string; changedAt:string}[] | undefined, now=Date.now()): string | null {
  const relevant = (history ?? []).filter(h => ['PENDING_VEHICLE','STANDBY','READY_FOR_DELIVERY','IN_PROGRESS','QUALITY_CHECK','VEHICLE_RECEIVED','DELIVERED','CANCELLED'].includes(h.status));
  if (relevant.some(h => !Number.isFinite(Date.parse(h.changedAt)) || Date.parse(h.changedAt) > now)) return null;
  const latest = [...relevant].sort((a,b) => Date.parse(a.changedAt)-Date.parse(b.changedAt)).at(-1);
  return latest?.status === 'READY_FOR_DELIVERY' ? latest.changedAt : null;
}

/** A repair priced after a look is booked with no length, so its stored end equals its start: that is "not set", not a promise. */
export const hasPlannedEnd = (v: { scheduledAt: string; estimatedEndAt: string }): boolean => !(Date.parse(v.estimatedEndAt) <= Date.parse(v.scheduledAt));

export function visitTiming(
  v: { status: JobStatus; scheduledAt: string; estimatedEndAt: string; statusHistory?:readonly {status:string;changedAt:string}[]; quoteStatus?: VisitQuoteStatus; stay?: CarStay | null; estimatedEndDate?: string; bayReleasedAt?: string; bayReleasedBy?: string },
  now: number = Date.now(),
  opts: VisitTimingOptions = {},
): VisitTiming {
  const base = { soon: false, needsAttention: false, minutes: 0 };
  // Statuses that are over: nothing to time.
  if (v.status === "DELIVERED" || v.status === "CANCELLED") return { ...base, phase: "closed", label: "", tone: "neutral" };
  // Arrived but the quote is not approved yet: work cannot start, so no overrun and no planned end (QA-10).
  if (quoteBlocksWork(v.quoteStatus) && (v.status === "STANDBY" || v.status === "VEHICLE_RECEIVED" || v.status === "IN_PROGRESS" || v.status === "QUALITY_CHECK"))
    return { ...base, phase: "quote_pending", label: "Quote pending", tone: "accent", quote: v.quoteStatus };
  // Arrived and waiting for a bay: no window is reserved, so no countdown or lateness applies.
  if (v.status === "STANDBY") return { ...base, phase: "standby", label: "Arrived, waiting for a bay", tone: "accent" };
  if (v.status === "READY_FOR_DELIVERY") {
    const at=recordedReadyAt(v.statusHistory,now),minutes=at?Math.floor((now-Date.parse(at))/60000):null;
    return {...base,phase:"ready",label:minutes===null?"Collection pending · ready date needs review":`Collection pending · ready recorded ${formatSpan(minutes)} ago`,tone:"warning",needsAttention:true,minutes:minutes??0};
  }
  // Drying outside: the promised day counts, not the end of the work in the bay.
  if (isOutside(v)) {
    const home = goesHomeOn({ stay: v.stay ?? null, estimatedEndDate: v.estimatedEndDate ?? studioDay(Date.parse(v.estimatedEndAt)) }), today = studioDay(now);
    const over = Math.round((Date.parse(home) - Date.parse(today)) / 864e5);
    if (over < 0) return { ...base, phase: "overrun", label: `Should have gone home ${dayWords(home)}`, tone: "error", needsAttention: true, minutes: -over * 1440 };
    return { ...base, phase: "drying", label: over === 0 ? GOES_TODAY : `Goes home ${dayWords(home)}`, tone: over === 0 ? "warning" : "neutral", needsAttention: over === 0, minutes: over * 1440 };
  }
  const start = Date.parse(v.scheduledAt);
  const end = Date.parse(v.estimatedEndAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return { ...base, phase: "unknown", label: "", tone: "neutral" };
  const min = (ms: number) => Math.floor(ms / 60000);

  switch (v.status) {
    case "VEHICLE_RECEIVED":
    case "IN_PROGRESS":
    case "QUALITY_CHECK":
      if (!hasPlannedEnd(v)) return { ...base, phase: "unknown", label: "", tone: "neutral" };
      if (now > end) return { ...base, phase: "overrun", label: `Over planned end by ${formatSpan(min(now - end))}`, tone: "error", needsAttention: true, minutes: min(now - end) };
      return { ...base, phase: "running", label: `Planned end in ${formatSpan(min(end - now))}`, tone: "accent", minutes: min(end - now) };
    case "PENDING_VEHICLE": {
      if (now < start) {
        const until = min(start - now);
        const soon = until <= (opts.soonMinutes ?? 0);
        return { ...base, phase: "upcoming", label: `In ${formatSpan(until)}`, tone: soon ? "warning" : "neutral", soon, minutes: until };
      }
      if (now < end) {
        const since = min(now - start);
        const late = opts.lateAfterMinutes !== undefined && since >= opts.lateAfterMinutes;
        return { ...base, phase: "due", label: late ? `Late, ${formatSpan(since)} past start` : since === 0 ? "Due now" : `Due now, ${formatSpan(since)} since start`, tone: late ? "error" : "warning", needsAttention: true, minutes: since };
      }
      return { ...base, phase: "not_arrived", label: `Not arrived, slot ended ${formatSpan(min(now - end))} ago`, tone: "error", needsAttention: true, minutes: min(now - end) };
    }
    default: {
      // Compile time: adding a JobStatus without handling it above fails the build (this assignment).
      // Run time: stored data can still hold a status this build does not know. Report it as unknown timing,
      // never closed and never a raw status string.
      const _exhaustive: never = v.status;
      void _exhaustive;
      return { ...base, phase: "unknown", label: "", tone: "neutral" };
    }
  }
}

/** One rule for every screen: draw a timing badge only when there is text to show (never a blank pill). */
export const hasTimingLabel = (t: Pick<VisitTiming, "label">): boolean => t.label !== "";

/** Customer-facing line, built from the structured phase. Factual and neutral; no ETA beyond the planned end. Empty = show nothing. */
export function customerTimingLine(t: Pick<VisitTiming, "phase" | "minutes" | "label"> & { quote?: VisitTiming["quote"] }): string {
  switch (t.phase) {
    case "upcoming": return t.label;
    case "due": return "Your slot has started";
    case "not_arrived": return "Your slot has ended and your car has not been checked in";
    case "running": return `Planned end in ${formatSpan(t.minutes)}`;
    case "overrun": return "Taking longer than planned";
    case "drying": return `Drying. ${t.label}`;
    case "ready": return "Ready to go home";
    case "standby": return "Your car has arrived and is waiting for a bay";
    case "quote_pending": return t.quote === "requested" ? "Waiting for the studio's quote" : "Waiting for your quote approval";
    case "unknown":
    case "closed": return "";
  }
}
