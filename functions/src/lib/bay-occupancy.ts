// What holds these bays around a day, for a booking that changes its own time or work. Its own hold is left out.
// Reads only, inside the caller's transaction and before any write.
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { hasReleasedBay, isReservationBackedPending, MAX_SERVICE_SPAN_DAYS, type ServiceJob, type StudioConfig } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { buildOccupiedInterval, type OccupiedInterval } from "./availability.js";
import { addPhysicalHolds, physicallyHeldBayIds, readBayTypeLocks } from "./bay-type-lock.js";
import { activeReservationsForBays } from "./bay-reservations.js";
import { addDays } from "./schedule.js";

export async function readBayOccupancy(tx: Transaction, db: Firestore, i: { tenantId: string; studioId: string; bookingId: string; jobId: string | null; bays: StudioConfig["bays"]; date: string; timezone: string }) {
  const ids = i.bays.map((b) => b.id);
  // Type lock before any occupancy read; a bay a car is physically in is not free today, later days stay bookable.
  const typeLocks = await readBayTypeLocks(tx, db, i.tenantId, i.studioId, [...new Set(i.bays.map((b) => b.bayType))]);
  const heldBays = await physicallyHeldBayIds((q) => tx.get(q), db, i.studioId, ids, i.jobId ? [i.jobId] : []);
  const occupied = new Map<string, OccupiedInterval[]>();
  for (const id of ids) {
    const jobs = await tx.get(
      db.collection(COLLECTIONS.jobs()).where("studioId", "==", i.studioId).where("bayId", "==", id)
        .where("scheduledDate", ">=", addDays(i.date, -MAX_SERVICE_SPAN_DAYS)).where("scheduledDate", "<=", addDays(i.date, MAX_SERVICE_SPAN_DAYS)),
    );
    occupied.set(id, jobs.docs.map((d) => d.data() as ServiceJob)
      .filter((j) => j.bookingId !== i.bookingId && !hasReleasedBay(j) && j.status !== "CANCELLED" && j.status !== "DELIVERED" && !isReservationBackedPending(j))
      .map((j) => buildOccupiedInterval(j.scheduledAt, j.estimatedEndAt)));
  }
  for (const [id, list] of await activeReservationsForBays((q) => tx.get(q), db, i.studioId, ids, i.bookingId)) occupied.set(id, [...(occupied.get(id) ?? []), ...list]);
  addPhysicalHolds(occupied, heldBays, new Date(), i.timezone);
  return { typeLocks, occupied };
}
