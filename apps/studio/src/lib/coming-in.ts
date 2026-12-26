// The day's arrivals in one list, whichever way the customer booked. Pure, so the order and the words can be tested.
import { isKeptOutside, VISIT_WINDOW_HOURS, visitNotStarted, type Booking, type ServiceJob, type VisitRequestRead } from "@autodeck/core";

export type Arrival =
  | { kind: "job"; id: string; at: string; job: ServiceJob }
  | { kind: "visit"; id: string; at: string; visit: VisitRequestRead }
  | { kind: "booking"; id: string; at: string; booking: Booking };

export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Today, Tomorrow, then weekday names. */
export function dayChips(today: string, count = 7): { id: string; label: string }[] {
  return Array.from({ length: count }, (_, i) => {
    const id = addDays(today, i);
    return { id, label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : new Date(`${id}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" }) };
  });
}

/** "11:00" or "From 1:00": a planned visit has a part of the day, not a minute. */
export function clock(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).replace(/\s?(am|pm)$/i, "");
}
const WINDOW_WORD: Record<VisitRequestRead["window"], string> = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" };
/** Booked for a later day, and coming this evening. */
const tonight = (a: Arrival, day: string) => a.kind === "job" && a.job.dropOffDay === day && a.job.scheduledDate > day;
export const arrivalTime = (a: Arrival, day: string) => (tonight(a, day) ? "This evening" : a.kind === "visit" && visitNotStarted(a.visit) ? "Continue" : a.kind === "visit" ? WINDOW_WORD[a.visit.window] : clock(a.at));

/** Cars still to come that day, earliest first; a car that is here with nothing saved yet leads the list. A multi-day job that started earlier is already here, so it is not listed. */
export function arrivals(day: string, jobs: ServiceJob[], visits: VisitRequestRead[], bookings: Booking[]): Arrival[] {
  const list: Arrival[] = [
    ...jobs.filter((j) => j.status === "PENDING_VEHICLE" && !j.waitingSince && !isKeptOutside(j)).map((job) => ({ kind: "job" as const, id: job.id, at: job.scheduledAt, job })),
    ...visits.filter((v) => v.status === "expected" || visitNotStarted(v)).map((visit) => ({ kind: "visit" as const, id: visit.id, at: visitNotStarted(visit) ? `${day}T00:00:00+05:30` : `${day}T${VISIT_WINDOW_HOURS[visit.window].start}:00+05:30`, visit })),
    ...bookings.map((booking) => ({ kind: "booking" as const, id: booking.id, at: booking.scheduledAt, booking })),
  ];
  return list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id));
}

/** Kept bookings: the car did not come, and the customer has not picked a new time yet. Longest wait first. A product on order is the Office's to follow. */
export const waitingForTime = (jobs: ServiceJob[]): ServiceJob[] => jobs.filter((j) => j.status === "PENDING_VEHICLE" && !!j.waitingSince && !j.onOrder).sort((a, b) => a.waitingSince!.localeCompare(b.waitingSince!) || a.id.localeCompare(b.id));

export interface DayRest { here: ServiceJob[]; done: ServiceJob[]; cancelled: ServiceJob[]; missed: VisitRequestRead[]; came: VisitRequestRead[] }
/** Everything else that day, so nothing booked ever disappears from view. */
export function dayRest(jobs: ServiceJob[], visits: VisitRequestRead[]): DayRest {
  return {
    here: jobs.filter((j) => isKeptOutside(j) || !["PENDING_VEHICLE", "DELIVERED", "CANCELLED"].includes(j.status)),
    done: jobs.filter((j) => j.status === "DELIVERED"),
    cancelled: jobs.filter((j) => j.status === "CANCELLED"),
    missed: visits.filter((v) => v.status === "no_show" || v.status === "withdrawn"),
    came: visits.filter((v) => v.status === "arrived" && !visitNotStarted(v)),
  };
}
/** "2 here, 3 done, 1 cancelled"; empty when there is nothing else that day. */
export function restLine(r: DayRest): string {
  return ([[r.here.length, "here"], [r.done.length, "done"], [r.cancelled.length + r.missed.length, "cancelled"]] as const).filter(([n]) => n > 0).map(([n, w]) => `${n} ${w}`).join(", ");
}
