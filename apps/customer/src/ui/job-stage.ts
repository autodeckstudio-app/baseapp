import { dayWords, isOutside, JOB_STATUS_LABEL, type CarStay } from "@autodeck/core";
/** Customer-facing stages of a studio job. Four steps, plain words, one sentence each. */
export const STAGES = [JOB_STATUS_LABEL.VEHICLE_RECEIVED, JOB_STATUS_LABEL.IN_PROGRESS, JOB_STATUS_LABEL.QUALITY_CHECK, JOB_STATUS_LABEL.READY_FOR_DELIVERY] as const;

const BY_STATUS: Record<string, { index: number; headline: string; line: string }> = {
  PENDING_VEHICLE: { index: -1, headline: "Waiting for your car", line: "Bring it in at your booked time." },
  VEHICLE_RECEIVED: { index: 0, headline: JOB_STATUS_LABEL.VEHICLE_RECEIVED, line: "The team has your car and will start shortly." },
  IN_PROGRESS: { index: 1, headline: JOB_STATUS_LABEL.IN_PROGRESS, line: "Your car is being worked on now." },
  QUALITY_CHECK: { index: 2, headline: JOB_STATUS_LABEL.QUALITY_CHECK, line: "Nearly done. The team is checking the finish." },
  READY_FOR_DELIVERY: { index: 3, headline: JOB_STATUS_LABEL.READY_FOR_DELIVERY, line: "Your car is ready to collect from the studio." },
  DELIVERED: { index: 3, headline: JOB_STATUS_LABEL.DELIVERED, line: "Thanks for choosing AutoDeck." },
};

/** `slotStarted`: the booked start time has passed and the car has not arrived. "Bring it in at your booked time" would then
 *  be stale advice, so the line only states the fact (no new policy, no promised time). The exact phase is owned by the timing pane above it, so this line says nothing about start or end. */
export function jobStage(status: string, slotStarted = false, quoteStatus?: string | null): { index: number; headline: string; line: string } | null {
  const s = BY_STATUS[status] ?? null;
  const q = s && status !== "DELIVERED" && status !== "READY_FOR_DELIVERY" ? quoteLine(quoteStatus) : null;
  if (s && q) return { ...s, line: q };
  return s && status === "PENDING_VEHICLE" && slotStarted ? { ...s, line: "Your car has not arrived yet." } : s;
}

/** The same stage while the car stands outside: the bay work is done, so "working on it now" would not be true. */
export function dryingStage<S extends { headline: string; line: string } | null>(stage: S, job: { status: string; bayReleasedAt?: string; bayReleasedBy?: string; stay?: CarStay | null } | null | undefined): S {
  return stage && job && isOutside(job) ? { ...stage, headline: "Drying", line: job.stay ? `It rests before the last look. Goes home ${dayWords(job.stay.until)}.` : "It rests before the last look." } : stage;
}

/** QA-11: while a studio quote is open, the card says who it waits on instead of "will start shortly". */
export function quoteLine(quoteStatus?: string | null): string | null {
  return quoteStatus === "quoted" ? "A quote is waiting for your approval" : quoteStatus === "requested" ? "The studio is preparing your quote" : null;
}

/** The card's button: open the booking's quote when it waits for the customer, otherwise track the visit. */

/** An "expected ready" time is only worth showing while it is still ahead of us (a multi-day walk-in can carry a stale one). */
export function readyIsAhead(date: string, time: string, now = Date.now()): boolean {
  const t = Date.parse(`${date}T${time.length === 5 ? time + ":00" : time}+05:30`);
  return !Number.isNaN(t) && t > now;
}

export type TimelineStep = { label: string; at: string | null; state: "done" | "now" | "next" };
const STEP_STATUS = ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"] as const;
const STEP_LABEL = STEP_STATUS.map((s) => JOB_STATUS_LABEL[s]);

/** The four visible steps with the time each began, from the job's own status history. Staff notes are never shown. */
export function jobTimeline(status: string, history: Array<{ status: string; changedAt: string }>): TimelineStep[] {
  const cur = jobStage(status)?.index ?? -1;
  return STEP_STATUS.map((s, i) => {
    const stepStatus = status === "DELIVERED" && i === 3 ? "DELIVERED" : s;
    const hit = history.filter((h) => h.status === stepStatus).sort((a, b) => a.changedAt.localeCompare(b.changedAt))[0];
    const state: TimelineStep["state"] = i < cur || (status === "DELIVERED" && i <= cur) ? "done" : i === cur ? "now" : "next";
    return { label: status === "DELIVERED" && i === 3 ? JOB_STATUS_LABEL.DELIVERED : STEP_LABEL[i]!, at: hit && state !== "next" ? hit.changedAt : null, state };
  });
}
