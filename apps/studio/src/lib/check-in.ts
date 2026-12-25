// Find the booking behind a customer's check-in code. The code is only a pointer (see core booking-code.ts):
// every match is shown, and staff confirm the car before anything is saved.
import { collection, getDocs, query, where } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { bookingCode, parseBookingCode, type ServiceJob, type VisitRequestRead } from "@autodeck/core";
import { db } from "./firebase";
import { getWaitingJobs } from "./studio-service";
import { getExpectedVisits } from "./expected-visits";

export type CheckInMatch = { kind: "job"; job: ServiceJob } | { kind: "visit"; visit: VisitRequestRead };

/** What the scanner or the keyboard gave, as a clean code. "AD-" may be left out when typing. */
export function readCheckInCode(text: string): string | null {
  return parseBookingCode(text) ?? parseBookingCode(`AD${text}`);
}

export function matchCheckIn(code: string, jobs: ServiceJob[], visits: VisitRequestRead[]): CheckInMatch[] {
  return [
    ...jobs.filter((j) => j.bookingId && j.status !== "CANCELLED" && bookingCode(j.bookingId) === code).map((job) => ({ kind: "job" as const, job })),
    ...visits.filter((v) => (v.status === "expected" || v.status === "arrived") && bookingCode(v.id) === code).map((visit) => ({ kind: "visit" as const, visit })),
  ];
}

const dayFrom = (today: string, n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Bookings from three days ago to a month ahead: people come early, late and on the wrong day. Kept bookings of any age count too. */
export async function findCheckIn(tenantId: string, studioId: string, code: string, today: string): Promise<CheckInMatch[]> {
  const [waiting, jobs, ...visits] = await Promise.all([
    getWaitingJobs(tenantId, studioId),
    getDocs(query(collection(db, COLLECTIONS.jobs()), where("tenantId", "==", tenantId), where("studioId", "==", studioId), where("scheduledDate", ">=", dayFrom(today, -3)), where("scheduledDate", "<=", dayFrom(today, 31)))),
    ...[-1, 0, 1, 2].map((n) => getExpectedVisits(studioId, dayFrom(today, n))),
  ]);
  const near = jobs.docs.map((d) => ({ ...d.data(), id: d.id }) as ServiceJob);
  return matchCheckIn(code, [...near, ...waiting.filter((w) => !near.some((j) => j.id === w.id))], visits.flatMap((v) => v.requests));
}
