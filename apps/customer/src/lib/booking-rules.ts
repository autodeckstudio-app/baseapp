// Reschedule and cancel rules for a customer booking, shared by the booking page and the Bookings list.
import type { Booking } from "@autodeck/core";
import { sameDayMoveDate, isBookingMissed, needsNewTime, visitPaid, cancelTerms, canMoveFree, freeHours, rulesOf, settle } from "@autodeck/core";

const NON_RESCHEDULABLE_STATUS_REASONS: Record<string, string> = {
  PENDING: "This booking is still awaiting studio confirmation.",
  ACTIVE: "Your vehicle is already at the studio - contact the studio to change the schedule.",
  COMPLETED: "This booking is already completed.",
  CANCELLED: "This booking has been cancelled.",
  EXPIRED: "This booking has expired.",
};

/** On the booked day, until closing, the visit can always move to a later free time that same day. It does not use up a change.
 *  Null when that is not possible, or when the ordinary change (any day) is still open. */
export function laterTodayOnly(booking: Booking, category?: string | null): string | null {
  const today = booking.visitId ? null : sameDayMoveDate(booking);
  return today && !needsNewTime(booking) && !ordinaryChange(booking, category).eligible ? today : null;
}

export function getRescheduleEligibility(booking: Booking, category?: string | null): { eligible: boolean; reason: string | null } {
  // The car did not come and the booking is kept: any free time, for every service. The visit moves as one.
  if (needsNewTime(booking) && !booking.visitId) return { eligible: true, reason: null };
  return laterTodayOnly(booking, category) ? { eligible: true, reason: null } : ordinaryChange(booking, category);
}

/** One free change for every booking, with one service or several, until its longest free time ends (core booking-rule-set.ts). */
function ordinaryChange(booking: Booking, category?: string | null): { eligible: boolean; reason: string | null } {
  if (booking.visitId) return { eligible: false, reason: "Message us to move this visit, so its services stay together." };
  if (isBookingMissed(booking)) return { eligible: false, reason: "This booking ended at closing time. Book again any time." };
  if (booking.status !== "CONFIRMED") {
    if (booking.status === "PENDING" && (booking.payMode === "online" || Boolean(booking.holdExpiresAt))) return { eligible: false, reason: "This booking is waiting for payment. Pay to confirm it, then you can reschedule." };
    return { eligible: false, reason: NON_RESCHEDULABLE_STATUS_REASONS[booking.status] ?? "This booking can't be rescheduled." };
  }
  const rules = rulesOf(booking), used = booking.rescheduleCount ?? 0, lines = kindsOf(booking, category).map((c) => ({ category: c }));
  if (used >= rules.freeMoves) return { eligible: false, reason: "You have used your free change. Message us and we will find a new time." };
  if (canMoveFree({ lines, scheduledAtMs: Date.parse(booking.scheduledAt), nowMs: Date.now(), movesUsed: used, rules })) return { eligible: true, reason: null };
  return { eligible: false, reason: `Less than ${Math.max(...lines.map((l) => freeHours(l.category, rules)))} hours before your time. Message us and we will help.` };
}

const kindsOf = (booking: Booking, category?: string | null): (string | null | undefined)[] => (booking.cancelCategories?.length ? booking.cancelCategories : [category]);

/** What was paid so far, or null when this screen cannot know it. */
function paidPaise(b: Booking): number | null {
  if (b.paymentStatus === "paid") return b.totalAmount;
  if (b.paymentStatus === "partial" || b.advancePaidAt) return b.combinedPayment?.payNowPaise ?? null;
  return 0;
}

export interface CancelState { canCancel: boolean; lateToCancel: boolean; freeUntilMs: number; feePaise: number; refundPaise: number | null }
/** Whether the customer can cancel here, and what it costs now. Never more than was paid. The same calculation as the server (core cancel-charge.ts).
 *  Once the car is at the studio (ACTIVE) there is no online cancel: call the studio. */
export function cancelState(booking: Booking, now = Date.now(), category?: string | null): CancelState {
  const missed = isBookingMissed(booking, now);
  const canCancel = !missed && (booking.status === "CONFIRMED" || booking.status === "PENDING");
  const lateToCancel = !missed && booking.status === "ACTIVE";
  const terms = cancelTerms(booking, { categories: kindsOf(booking, category), scheduledAtMs: Date.parse(booking.scheduledAt), nowMs: now }), paid = paidPaise(booking);
  // Kept for a new time with nothing paid: there is no slot left to charge for.
  const due = needsNewTime(booking, now) && !visitPaid(booking) ? 0 : terms.feePaise, money = settle(paid ?? due, due);
  return { canCancel, lateToCancel, freeUntilMs: terms.freeUntilMs, feePaise: money.chargePaise, refundPaise: paid === null ? null : money.refundPaise };
}

/** Extra services of a saved multi-service booking (lines minus the primary). Reschedule must ask for times that fit the whole visit, not the primary service alone. */
export function extraServiceIdsOf(booking: { serviceId: string; lines?: Array<{ serviceId: string }> }): string[] {
  return (booking.lines ?? []).map((l) => l.serviceId).filter((id) => id !== booking.serviceId);
}

const IST_MS = 5.5 * 3600_000;

/** "Expected ready" for the booking page. Never shows a time before the booking starts: if the stored end
 *  (studio date and time) is earlier than the start, use estimatedEndAt when that is sane, otherwise show nothing.
 *  An end equal to the start means no time was planned yet (a repair priced after a look): also nothing. */
export function expectedReady(b: Pick<Booking, "scheduledAt" | "estimatedEndAt" | "estimatedEndDate" | "estimatedEndTime" | "stay">): { date: string; time: string | null } | null {
  // A car that stays to dry goes home on a day, not at the hour the bay work ends.
  if (b.stay) return { date: b.stay.until, time: null };
  const start = new Date(b.scheduledAt).getTime();
  if (Number.isNaN(start)) return null;
  const fromFields = new Date(`${b.estimatedEndDate}T${b.estimatedEndTime || "00:00"}:00Z`).getTime() - IST_MS;
  const fromInstant = new Date(b.estimatedEndAt).getTime();
  const end = !Number.isNaN(fromFields) && fromFields > start ? fromFields : !Number.isNaN(fromInstant) && fromInstant > start ? fromInstant : null;
  if (end === null) return null;
  const ist = new Date(end + IST_MS).toISOString();
  return { date: ist.slice(0, 10), time: ist.slice(11, 16) };
}

const AT_STUDIO_JOB = ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"];

/** The caption under the price block for an unpaid booking. Copy only: it never changes payment state. The bring-your-car line is shown only before the vehicle is at the studio. */
export function nextStepLine(o: { giftCovered: boolean; jobStatus?: string | null; time: string }): string {
  const atStudio = !!o.jobStatus && AT_STUDIO_JOB.includes(o.jobStatus);
  if (o.giftCovered) return atStudio ? "Your gift covers this wash." : `Next: bring your car at ${o.time}. Your gift covers this wash.`;
  return atStudio ? "You pay at the studio, and the team marks it paid once you do." : `Next: bring your car at ${o.time}. You pay at the studio, and the team marks it paid once you do.`;
}

/** Title of the time row under the booking details. The time is the plan, not a current estimate, once the planned end has
 *  passed without arrival or the job runs past it. Same time value either way; no new estimate is made. */
export function readyRowTitle(phase: string | undefined | null, stays = false): "Planned end" | "Expected ready" | "Goes home" {
  if (stays) return "Goes home";
  return phase === "not_arrived" || phase === "overrun" ? "Planned end" : "Expected ready";
}

/** QA-10: while the quote is not approved no work can start, so no planned end or expected-ready time is shown. */
export function showsPlannedEnd(phase: string | undefined | null): boolean {
  return phase !== "quote_pending";
}

type RescheduleEntry = { mode: "loading" } | { mode: "today"; date: string } | { mode: "new-time" } | { mode: "direct" } | { mode: "none"; reason: string };
/** Which way the time can change now. undefined category = the services have not loaded yet: show nothing, not the wrong way. */
export function rescheduleEntry(booking: Booking, category?: string | null): RescheduleEntry {
  if (category === undefined) return { mode: "loading" };
  if (needsNewTime(booking) && !booking.visitId) return { mode: "new-time" };
  const today = laterTodayOnly(booking, category);
  if (today) return { mode: "today", date: today };
  const change = ordinaryChange(booking, category);
  return change.eligible ? { mode: "direct" } : { mode: "none", reason: change.reason! };
}

/** Format a studio-local date+time for display without letting the DEVICE timezone
 *  reinterpret the wall time: parsing "2026-11-10T14:00:00" bare reads it as
 *  device-local and the IST display then shifts on non-IST devices (reviewer
 *  finding). Pin the IST offset first, then format in IST. */
export function formatStudioLocal(date: string, time: string): string {
  const instant = new Date(`${date}T${time}:00+05:30`);
  return instant.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true });
}
