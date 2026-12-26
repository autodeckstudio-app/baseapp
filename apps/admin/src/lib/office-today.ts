// What the Office sees on Today: every bay with the car in it, cars waiting without a bay, and cars still to come.
// Pure, and built on the same steps and times as the Team app, so both apps say the same thing about a car.
import { carLook, type CarLook, hasReleasedBay, jobKind, KIND_LABEL, nextCarWaits, todayCar, visitCars, type JobKind, type ServiceJob, type TodayCar, type Vehicle, type VehicleSnapshot, type VisitQuoteStatus } from "@autodeck/core";
import { carName, workName } from "./office-board";

export type BayCar = { id: string; name: string; look: CarLook; note: string; late: boolean; progress: number };
export type BaySpot = { key: string; name: string; car: BayCar | null };
export type BayGroup = { key: JobKind | "waiting" | "outside"; label: string; spots: BaySpot[] };
export type StudioBay = { id: string; name: string; bayType?: string; active?: boolean };

/** A job points at its car; the car itself is saved on the job only after the customer removes it. */
export function withCars<J extends ServiceJob>(jobs: J[], cars: Record<string, VehicleSnapshot | null>): J[] {
  return jobs.map((j) => { const car = j.vehicleSnapshot ?? cars[j.vehicleId]; return car ? { ...j, vehicleSnapshot: car } : j; });
}
/** What the office needs from a car record. */
export const carFromRecord = (d: unknown): VehicleSnapshot | null => {
  const v = d as Vehicle;
  return { registrationNumber: v.registrationNumber ?? null, make: v.make ?? null, model: v.model ?? null, year: v.year ?? null, color: v.color ?? null, photoUrl: null };
};
export const noCar = (): VehicleSnapshot | null => null;
/** Shown for the moment before a car's own name arrives. */
export const CAR_WAIT = "Car";
export const isOnTodaysFloor = (j: ServiceJob, today: string): boolean => HERE.includes(j.status) || (j.status === "PENDING_VEHICLE" && !j.waitingSince && j.scheduledDate === today);

const HERE: readonly string[] = ["STANDBY", "VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"];
/** A bay is narrow: the model alone, or the full name when no model is saved. */
const shortName = (j: ServiceJob) => j.vehicleSnapshot?.model?.trim() || carName(j);

const NOTE: Partial<Record<TodayCar["step"], string>> = { price: "Price needed", ok: "Price sent", bay: "Needs a bay", start: "Not started", final: "Final check", give: "Ready", work: "Working", dry: "Drying" };
const bayCar = (t: TodayCar): BayCar => ({
  id: t.job.id, name: shortName(t.job), look: carLook(t.job.vehicleSnapshot), late: t.late, progress: t.progress,
  note: t.late || ((t.step === "work" || t.step === "dry") && t.note) ? t.note : NOTE[t.step] ?? "",
});

export function floorBays(jobs: ServiceJob[], bays: StudioBay[], quotes: Record<string, VisitQuoteStatus>, now: number): { groups: BayGroup[]; late: number; here: number } {
  const here = visitCars(jobs).filter((j) => HERE.includes(j.status))
    .map((j) => todayCar(j, j.bookingId ? quotes[j.bookingId] : undefined, now))
    .sort((a, b) => Number(b.late) - Number(a.late) || a.job.id.localeCompare(b.job.id));
  const open = bays.filter((b) => b.active !== false || here.some((t) => t.job.bayId === b.id && !hasReleasedBay(t.job)));
  const placed = new Set<string>();
  const groups: BayGroup[] = (["wash", "protection", "garage"] as const).map((kind) => ({
    key: kind, label: KIND_LABEL[kind],
    spots: open.filter((b) => (jobKind(b.bayType) ?? "garage") === kind).map((b) => {
      const t = here.find((x) => x.job.bayId === b.id && !hasReleasedBay(x.job));
      if (t) placed.add(t.job.id);
      return { key: b.id, name: b.name, car: t ? bayCar(t) : null };
    }),
  }));
  // Out of its bay and still with us: drying, or ready to go home.
  const outside = here.filter((t) => hasReleasedBay(t.job));
  if (outside.length) groups.push({ key: "outside", label: "Outside", spots: outside.map((t) => ({ key: t.job.id, name: "", car: bayCar(t) })) });
  // A car with no bay, or a second car recorded in the same bay, is never hidden.
  const rest = here.filter((t) => !placed.has(t.job.id) && !hasReleasedBay(t.job));
  if (rest.length) groups.unshift({ key: "waiting", label: "Not in a bay", spots: rest.map((t) => ({ key: t.job.id, name: "", car: bayCar(t) })) });
  return { groups: groups.filter((g) => g.spots.length), late: here.filter((t) => t.late).length, here: here.length };
}

/** The one line at the top of Today. */
export function floorHeadline(late: number, here: number): string {
  if (late) return `${late} ${late === 1 ? "car" : "cars"} late`;
  return here ? `${here} ${here === 1 ? "car" : "cars"} here` : "No cars yet";
}

export type Arrival = { key: string; car: string; look: CarLook; work: string; when: string; href: string; /** The car in its bay will not be out in time. */ late: boolean };
/** Booked cars that have not arrived, in time order. */
export function arrivalsToday(jobs: ServiceJob[], today: string, now: number): Arrival[] {
  return visitCars(jobs).filter((j) => j.status === "PENDING_VEHICLE" && !j.waitingSince && j.scheduledDate === today)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
    .map((j) => ({
      key: j.id, car: carName(j), look: carLook(j.vehicleSnapshot), work: workName(j), href: `/jobs/${j.id}`, late: nextCarWaits(jobs, j.bayId, now)?.id === j.id,
      when: new Date(j.scheduledAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).replace(/\s?(am|pm)$/i, ""),
    }));
}
