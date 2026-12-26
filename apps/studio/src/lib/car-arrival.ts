// What staff note when a car comes in: km, marks it already had, one photo. And one photo when it is ready.
import { httpsCallable } from "firebase/functions";
import type { CarArrival, ServiceJob } from "@autodeck/core";
import { functions } from "./firebase";

export type Marks = "none" | "some" | null;
export interface ArrivalForm { km: string; marks: Marks; damage: string; photo: Blob | null }
export interface ArrivalInput { odometer: number | null; damage: string | null }

export const readKm = (text: string): number | null => {
  const digits = text.replace(/[^\d]/g, "");
  return digits ? Number(digits) : null;
};

/** Everything is optional so a busy desk is never stuck; only a half answer is stopped. */
export function checkArrival(f: ArrivalForm): { ok: true; touched: boolean; input: ArrivalInput } | { ok: false; error: string } {
  const odometer = readKm(f.km);
  if (f.km.trim() && odometer === null) return { ok: false, error: "Write the km as a number." };
  if (odometer !== null && odometer > 2_000_000) return { ok: false, error: "Check the km. That is too many." };
  const damage = f.marks === "some" ? f.damage.trim() : "";
  if (f.marks === "some" && damage.length < 2) return { ok: false, error: "Write where the marks are, or choose No marks." };
  return { ok: true, touched: odometer !== null || f.marks !== null || f.photo !== null, input: { odometer, damage: damage || null } };
}

/** A gentle warning, never a stop: the last reading may have been the wrong one. */
export function kmWarning(km: string, last: number | null | undefined): string | null {
  const now = readKm(km);
  return now !== null && typeof last === "number" && now < last ? `Last time it was ${last.toLocaleString("en-IN")} km. Check the number.` : null;
}

/** Only a booked car that is not in a shared visit moves to "Car is here" from this screen. */
export const arrivesHere = (job: Pick<ServiceJob, "status" | "visitId" | "waitingSince" | "droppedOffAt">): boolean => job.status === "PENDING_VEHICLE" && !job.visitId && !job.waitingSince && !job.droppedOffAt;

/** The car came before its day: it stays with us, and its bay is kept for its own time. */
export async function keepForItsDay(bookingId: string): Promise<void> {
  await httpsCallable(functions, "earlyDrop")({ bookingId, step: "here" });
}

export async function saveCarArrival(jobId: string, input: ArrivalInput & { photo: string | null }): Promise<{ arrival: CarArrival; updatedAt: string }> {
  return (await httpsCallable<unknown, { arrival: CarArrival; updatedAt: string }>(functions, "saveCarArrival")({ jobId, ...input })).data;
}
export async function saveCarReadyPhoto(jobId: string, photo: string): Promise<void> {
  await httpsCallable(functions, "saveCarReadyPhoto")({ jobId, photo });
}
