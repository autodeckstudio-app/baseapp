// The Cars board: every car of one day in four columns, from coming in to ready. Pure, and on the same steps
// and times as Today and the Team app.
import { carLook, earlyToday, isKeptOutside, startsWord, type CarLook, todayCar, vehicleSnapshotLabel, visitNotStarted, type ServiceJob, type VehicleSnapshot, type VisitQuoteStatus, type VisitRequestRead, type VisitIntakeRead, type VisitWindow } from "@autodeck/core";
import { shiftDay, studioToday } from "./format";

export type BoardKey = "coming" | "waiting" | "working" | "ready";
export const BOARD: { key: BoardKey; label: string; empty: string }[] = [
  { key: "coming", label: "Coming in", empty: "No more cars" },
  { key: "waiting", label: "Waiting", empty: "No car waiting" },
  { key: "working", label: "Working", empty: "No car in work" },
  { key: "ready", label: "Ready", empty: "No car ready" },
];
export type Team = "" | "studio" | "garage";
export type BoardCard = {
  key: string; column: BoardKey; car: string; look: CarLook; work: string; note: string; tone: "plain" | "act" | "late" | "ok";
  progress: number; order: string; job?: ServiceJob; visit?: VisitRequestRead; intake?: VisitIntakeRead;
};

export const WINDOW_SHORT: Record<VisitWindow, string> = { morning: "10 to 1", afternoon: "1 to 5", evening: "5 to 8" };
/** A window sorts by its first hour, among cars booked for an exact time. */
const WINDOW_AT: Record<VisitWindow, string> = { morning: "10:00", afternoon: "13:00", evening: "17:00" };

const time24 = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export const carName = (j: ServiceJob): string => vehicleSnapshotLabel(j.vehicleSnapshot) || j.vehicleSnapshot?.registrationNumber || (j.lines?.[0]?.name ?? "Car");
export const workName = (j: ServiceJob): string => (j.lines ?? []).map((l) => l.name).join(", ");

/** Garage work: a car in a garage bay, or one with a quote that has no bay yet (check-ups wait in the free area). */
export const isGarageJob = (j: ServiceJob, garageBays: ReadonlySet<string>, quote: VisitQuoteStatus): boolean => (j.bayId ? garageBays.has(j.bayId) : Boolean(quote));

/** A car belongs to today until it leaves, however long ago it was booked. Another day shows only what is booked for it. */
export function isOnBoard(j: ServiceJob, day: string, today: string): boolean {
  if (j.waitingSince) return false; // no time yet: it is on the Bookings page
  if (day !== today) return j.status === "PENDING_VEHICLE" && j.scheduledDate === day;
  if (j.status === "DELIVERED") return studioToday(new Date(j.updatedAt)) === today;
  return j.status !== "CANCELLED" && (j.status !== "PENDING_VEHICLE" || j.scheduledDate <= today || earlyToday(j, today));
}

const COLUMN: Record<string, BoardKey> = { come: "coming", price: "waiting", office: "waiting", ok: "waiting", leave: "ready", bay: "waiting", start: "waiting", work: "working", dry: "working", final: "working", give: "ready", done: "ready" };

export function jobCard(j: ServiceJob, quote: VisitQuoteStatus, today: string, now: number): BoardCard {
  const t = todayCar(j, quote, now);
  const base = { key: j.id, car: carName(j), look: carLook(j.vehicleSnapshot), work: workName(j), progress: t.progress, job: j, column: COLUMN[t.step] ?? "working", order: j.scheduledAt } satisfies Partial<BoardCard>;
  const paid = j.paymentStatus === "paid" || j.totalAmount === 0;
  if (t.step === "done") return { ...base, note: paid ? "Handed over, paid" : "Handed over, to pay", tone: paid ? "ok" : "late", order: `z${j.updatedAt}` };
  if (j.dropOffDay === today && j.scheduledDate > today && t.step === "come") return { ...base, note: "This evening", tone: "plain", order: "119:00" };
  if (t.step === "come") return { ...base, note: j.scheduledDate < today ? `Was due ${shortDay(j.scheduledDate)}` : t.note, tone: j.scheduledDate < today ? "late" : "plain", order: j.scheduledDate < today ? `0${j.scheduledDate}` : `1${time24(j.scheduledAt)}` };
  if (t.late) return { ...base, note: t.note, tone: "late", order: `0${j.estimatedEndAt}` };
  const words = { price: "Price needed", office: "Price to check", leave: "Check is done", ok: "Customer is deciding", bay: isKeptOutside(j) ? startsWord(j, now) : "Waiting for a bay", start: "Not started", dry: t.note, final: "Final check", give: paid ? "Ready, paid" : "Ready, to pay", work: t.note || "Working" }[t.step];
  return { ...base, note: words, tone: t.step === "price" || t.step === "office" ? "act" : t.step === "give" && paid ? "ok" : "plain", order: `1${j.estimatedEndAt}` };
}

/** The car record gives the name and colour; the saved label (which carries the plate) stands in until it loads. */
export const visitCarName = (v: VisitRequestRead, car: VehicleSnapshot | null | undefined): string => vehicleSnapshotLabel(car) || v.vehicleLabel;

export function visitCard(v: VisitRequestRead, car?: VehicleSnapshot | null): BoardCard {
  if (visitNotStarted(v)) return { key: v.id, column: "waiting", car: visitCarName(v, car), look: carLook(car), work: v.lines.map((l) => l.name).join(", ") || "Check-up", visit: v, progress: 0, note: "Here, not started", tone: "act", order: "0" };
  const gone = v.status === "no_show" ? "Did not come" : null;
  return {
    key: v.id, column: "coming", car: visitCarName(v, car), look: carLook(car), work: v.lines.map((l) => l.name).join(", ") || "Check-up", visit: v, progress: 0,
    note: gone ?? WINDOW_SHORT[v.window], tone: gone ? "late" : "plain", order: `${gone ? "2" : "1"}${WINDOW_AT[v.window]}`,
  };
}

/** Several services, one price, no yes yet: the car waits, though no work exists until the customer agrees. */
export function intakeCard(i: VisitIntakeRead, car: VehicleSnapshot | null | undefined, now: number): BoardCard {
  const over = i.status === "offered" && i.expiresAt !== null && Date.parse(i.expiresAt) <= now;
  return {
    key: i.id, column: "waiting", car: vehicleSnapshotLabel(car) || i.vehicleLabel || "Car", look: carLook(car), work: i.lines.map((l) => l.name).join(", "), progress: 0, intake: i,
    note: i.status === "draft" ? "Price needed" : over ? "Price ran out" : "Customer is deciding", tone: i.status === "draft" || over ? "act" : "plain", order: i.status === "draft" || over ? "0" : "1",
  };
}

/** Cards in their columns; late and overdue cars first. A visit whose car has arrived is a job already, so it is not shown twice; a cancelled one is not coming. */
export function boardOf(cards: BoardCard[]): Record<BoardKey, BoardCard[]> {
  const out: Record<BoardKey, BoardCard[]> = { coming: [], waiting: [], working: [], ready: [] };
  for (const c of cards) if (c.visit?.status !== "arrived" && c.visit?.status !== "withdrawn") out[c.column].push(c);
  for (const list of Object.values(out)) list.sort((a, b) => a.order.localeCompare(b.order) || a.key.localeCompare(b.key));
  return out;
}

/** The next seven days, plus a day opened from the bookings grid beyond them. */
export function boardDays(today: string, open: string): { day: string; label: string }[] {
  const week = [0, 1, 2, 3, 4, 5, 6].map((n) => shiftDay(today, n));
  return (week.includes(open) ? week : [...week, open]).map((day, i) => ({
    day, label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: i < 7 ? "long" : "short", ...(i < 7 ? {} : { day: "numeric", month: "short" }), timeZone: "UTC" }),
  }));
}
