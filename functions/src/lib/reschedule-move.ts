import {carStay, hasReleasedBay, isReservationBackedPending} from "@autodeck/core";
// Shared transactional reschedule move (basket item 6, stage 2).
// Extracted from rescheduleBooking so the premium approve path moves the
// booking with the SAME capacity, freshness and money semantics - not a
// staff bypass and not a copy. The whole body runs in one transaction:
// the new slot is acquired (capacity re-validated against live occupancy)
// before the old one is released, and any failure rolls back everything.
// Payment/advance fields are never in the update set, so an approved move
// cannot duplicate or alter a payment.
import { HttpsError } from "firebase-functions/v2/https";
import type { Firestore } from "firebase-admin/firestore";
import type { Booking, ServiceJob, StudioConfig, AuditAction } from "@autodeck/core";
import { MAX_SERVICE_SPAN_DAYS, planStages, reservationsFromPlan, visitStages, type BayReservation, type Service } from "@autodeck/core";
import type { AuthorizedUser } from "@autodeck/auth";
import { COLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import { buildOccupiedInterval, generateDaySlots, type OccupiedInterval } from "./availability.js";
import { computeScheduleEnd, utcToLocalDate, utcToLocalTime, addDays } from "./schedule.js";
import { readBayTypeLocks, writeBayTypeLocks, physicallyHeldBayIds, addPhysicalHolds } from "./bay-type-lock.js";
import { activeReservationsForBays, releaseReservations, BAY_RESERVATIONS } from "./bay-reservations.js";

export type RescheduleMoveParams = {
  bookingId: string;
  newDate: string;
  newTime: string;
  newStart: Date;
  newEstimatedEndAt: Date;
  visitMinutes: number;
  /** A kept visit, a missed one, or a move to later the same day does not use up a change. */
  missed: boolean;
  /** A visit that needs more than one kind of bay: its services in work order. compatibleBays then holds the bays of every kind. */
  stages?: Service[] | null;
  auditAction: AuditAction;
  auditExtra?: { before?: Record<string, unknown>; after?: Record<string, unknown> };
  /** Extra booking fields merged into the same update (e.g. request state). */
  extraBookingUpdates?: Partial<Booking>;
  /** Extra freshness predicate run on the in-transaction re-read; throw to abort. */
  extraFreshnessCheck?: (freshBooking: Booking) => void;
};

export async function runRescheduleMove(
  db: Firestore,
  user: AuthorizedUser,
  booking: Booking,
  config: StudioConfig,
  compatibleBays: StudioConfig["bays"],
  params: RescheduleMoveParams,
): Promise<Booking> {
  const now = new Date().toISOString();

  return db.runTransaction(async (tx) => {
    // All reads before any writes. Re-read the booking inside the transaction
    // (see rescheduleBooking: concurrent changes must conflict, not overwrite).
    const freshBookingSnap = await tx.get(db.collection(COLLECTIONS.bookings()).doc(params.bookingId));
    const freshBooking = freshBookingSnap.data() as Booking | undefined;
    if (!freshBooking || freshBooking.status !== "CONFIRMED" || freshBooking.scheduledAt !== booking.scheduledAt || freshBooking.rescheduleCount !== booking.rescheduleCount) {
      throw new HttpsError("failed-precondition", "Booking changed. Reload it before rescheduling.");
    }
    if(freshBooking.visitId)throw new HttpsError('failed-precondition','Move this visit with the studio so its services stay together.');
    // Several bays: the whole visit is planned again as one. Without its plan it cannot move by itself.
    if(freshBooking.bayReservationIds?.length&&!params.stages)throw new HttpsError("failed-precondition","This visit uses more than one bay. The studio will coordinate any change to it.");
    params.extraFreshnessCheck?.(freshBooking);

    const jobsSnap = await tx.get(
      db.collection(COLLECTIONS.jobs()).where("bookingId", "==", params.bookingId).limit(1),
    );
    const jobDoc = jobsSnap.docs[0];
    if (jobDoc && (jobDoc.data() as ServiceJob).status !== "PENDING_VEHICLE") {
      throw new HttpsError("failed-precondition", "The vehicle has already arrived. Reload the job.");
    }

    // The booked resource decision is preserved: a booking is only moved within the bay type it was booked in. If
    // Admin has since mapped the service to a different bay type, nothing is reassigned automatically; staff review.
    const types = [...new Set(compatibleBays.map((b) => b.bayType))];
    const bookedType = config.bays.find((b) => b.id === freshBooking.bayId)?.bayType;
    // Only a KNOWN booked bay type that differs is refused; a booking with no recorded bay (older or missed
    // bookings) keeps the existing behaviour.
    if (types.length && bookedType !== undefined && !types.includes(bookedType)) {
      throw new HttpsError("failed-precondition", "This booking's bay type no longer matches the service's current bay mapping. The studio must review it before it can be moved.");
    }
    // Consistent mappings: re-read the studio bays inside this transaction; a concurrent Admin change aborts the move.
    const txConfig = (await tx.get(db.collection(COLLECTIONS.studioConfig()).doc(booking.studioId))).data() as StudioConfig | undefined;
    const txBayIds = (txConfig?.bays ?? []).filter((b) => b.active && types.includes(b.bayType)).map((b) => b.id).sort();
    if (txBayIds.join("|") !== compatibleBays.map((b) => b.id).sort().join("|") || txConfig?.bays.find((b) => b.id === freshBooking.bayId)?.bayType !== bookedType) {
      throw new HttpsError("aborted", "Studio bays changed. Reload before rescheduling.");
    }
    // Type lock before any occupancy read; a bay a vehicle is physically in is not a candidate.
    const typeLocks = await readBayTypeLocks(tx, db, booking.tenantId, booking.studioId, types);
    const heldBays = await physicallyHeldBayIds((q) => tx.get(q), db, booking.studioId, compatibleBays.map((b) => b.id), jobDoc ? [jobDoc.id] : []);
    // Re-validate availability for the new slot inside the transaction,
    // widened to a MAX_SERVICE_SPAN_DAYS range for multi-day jobs.
    const rangeStartDate = addDays(params.newDate, -MAX_SERVICE_SPAN_DAYS);
    const rangeEndDate = addDays(params.newDate, MAX_SERVICE_SPAN_DAYS);
    const bayOccupancy = new Map<string, OccupiedInterval[]>();
    for (const bay of compatibleBays) {
      const jobsOnBay = await tx.get(
        db
          .collection(COLLECTIONS.jobs())
          .where("studioId", "==", booking.studioId)
          .where("bayId", "==", bay.id)
          .where("scheduledDate", ">=", rangeStartDate)
          .where("scheduledDate", "<=", rangeEndDate),
      );
      const intervals: OccupiedInterval[] = [];
      for (const doc of jobsOnBay.docs) {
        const j = doc.data() as ServiceJob;
        // Exclude the current booking's own job from conflict check
        if (j.bookingId === params.bookingId) continue;
        if (hasReleasedBay(j)||j.status === "CANCELLED" || j.status === "DELIVERED" || isReservationBackedPending(j)) continue;
        intervals.push(buildOccupiedInterval(j.scheduledAt, j.estimatedEndAt));
      }
      bayOccupancy.set(bay.id, intervals);
    }

    // Other bookings' stage reservations are planned occupancy; this booking's own are being moved.
    const reservedByBay = await activeReservationsForBays((q) => tx.get(q), db, booking.studioId, compatibleBays.map((b) => b.id), params.bookingId);
    for (const [reservedBayId, list] of reservedByBay) bayOccupancy.set(reservedBayId, [...(bayOccupancy.get(reservedBayId) ?? []), ...list]);
    // A car physically in a bay blocks it for the rest of today; later days stay bookable.
    addPhysicalHolds(bayOccupancy, heldBays, new Date(), config.timezone);
    let assignedBayId: string | null = null;
    let minJobs = Infinity;
    let reservations: BayReservation[] = [];
    if (params.stages) {
      const allocations = planStages({
        startAt: params.newStart, stages: visitStages(params.stages).flat(), occupied: bayOccupancy, transferMinutes: 0,
        bays: compatibleBays.map((b) => ({ id: b.id, bayType: b.bayType, active: b.active })),
        workEnd: (start, minutes) => computeScheduleEnd(start, minutes, config.operatingHours, config.holidays, config.timezone),
      });
      if (allocations && jobDoc) {
        assignedBayId = allocations[0]!.bayId;
        const lines = params.stages.map((s, i) => ({ serviceId: s.id, name: s.name, stages: [allocations[i]!], estimatedCompletionAt: allocations[i]!.endAt }));
        reservations = reservationsFromPlan({ arrivalAt: params.newStart.toISOString(), lines, collectionEstimateAt: allocations.at(-1)!.endAt }, { tenantId: booking.tenantId, studioId: booking.studioId, bookingId: params.bookingId, jobId: jobDoc.id, createdAt: now });
      }
    }
    for (const bay of params.stages ? [] : compatibleBays) {
      const occupied = bayOccupancy.get(bay.id) ?? [];
      const localDay = new Date(`${params.newDate}T12:00:00Z`).getUTCDay();
      const hours = config.operatingHours.find(h => h.dayOfWeek === localDay);
      const offered = hours && !hours.closed && !config.holidays.includes(params.newDate) ? generateDaySlots({
        date: params.newDate, openTime: hours.open, closeTime: hours.close,
        serviceDurationMinutes: params.visitMinutes, occupiedIntervals: occupied,
        timezone: config.timezone, operatingHours: config.operatingHours, holidays: config.holidays,
      }) : [];
      if (offered.some(slot => slot.startAt === params.newStart.toISOString())) {
        if (occupied.length < minJobs) {
          minJobs = occupied.length;
          assignedBayId = bay.id;
        }
      }
    }
    if (!assignedBayId) {
      throw new HttpsError(
        "resource-exhausted",
        "No bays available for the new time slot. Please choose another time.",
      );
    }

    const newEndDate = utcToLocalDate(params.newEstimatedEndAt, config.timezone);
    const stay = booking.stay ? { stay: carStay(booking.stay.days, params.newDate, newEndDate, config) } : {};
    // Schedule-only update set: payment, advance, quote and money fields are
    // never touched, so the move cannot duplicate or alter a payment.
    const bookingUpdates: Partial<Booking> = {
      scheduledAt: params.newStart.toISOString(),
      scheduledDate: params.newDate,
      scheduledTime: params.newTime,
      estimatedEndAt: params.newEstimatedEndAt.toISOString(),
      estimatedEndDate: newEndDate,
      ...stay,
      estimatedEndTime: utcToLocalTime(params.newEstimatedEndAt, config.timezone),
      bayId: assignedBayId,
      rescheduleCount: booking.rescheduleCount + (params.missed ? 0 : 1),
      missedAt: null,
      missedForScheduledAt: null,
      waitingSince: null,
      ...(reservations.length ? { bayReservationIds: reservations.map((r) => r.id) } : {}),
      updatedAt: now,
      ...params.extraBookingUpdates,
    };

    writeBayTypeLocks(tx, typeLocks, now);
    tx.update(db.collection(COLLECTIONS.bookings()).doc(params.bookingId), bookingUpdates);

    if (jobDoc) {
      const job = jobDoc.data() as ServiceJob;
      tx.update(db.collection(COLLECTIONS.jobs()).doc(jobDoc.id), {
        scheduledAt: params.newStart.toISOString(),
        scheduledDate: params.newDate,
        // Buffer-free — same instant as the booking update above.
        estimatedEndAt: params.newEstimatedEndAt.toISOString(),
        estimatedEndDate: newEndDate,
        ...stay,
        bayId: assignedBayId,
        waitingSince: null,
        ...(reservations.length ? { bayReservationIds: reservations.map((r) => r.id), bayPlan: reservations.map((r) => ({ serviceId: r.serviceId, bayId: r.bayId, startAt: r.startAt, endAt: r.endAt })) } : {}),
        statusHistory: [
          ...job.statusHistory,
          {
            status: job.status,
            changedAt: now,
            changedBy: user.uid,
            notes: `Rescheduled to ${params.newDate} ${params.newTime}`,
          },
        ],
        updatedAt: now,
      });
    }

    // Same id for each service of this booking: the bays it held before are written over, and any left behind is freed.
    releaseReservations(tx, (freshBooking.bayReservationIds ?? []).filter((id) => !reservations.some((r) => r.id === id)).map((id) => db.collection(BAY_RESERVATIONS).doc(id)), user.uid, now);
    for (const r of reservations) tx.set(db.collection(BAY_RESERVATIONS).doc(r.id), r);

    writeAuditLog(tx, {
      action: params.auditAction,
      entityType: "Booking",
      entityId: params.bookingId,
      user,
      studioId: booking.studioId,
      before: {
        scheduledAt: booking.scheduledAt,
        bayId: booking.bayId,
        rescheduleCount: booking.rescheduleCount,
        ...params.auditExtra?.before,
      },
      after: {
        scheduledAt: params.newStart.toISOString(),
        bayId: assignedBayId,
        rescheduleCount: booking.rescheduleCount + (params.missed ? 0 : 1),
        ...params.auditExtra?.after,
      },
    });

    return { ...booking, ...bookingUpdates } as Booking;
  });
}
