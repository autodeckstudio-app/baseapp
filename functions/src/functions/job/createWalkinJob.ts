import { findOpenQuoteBooking, quoteStatusWords } from "../../lib/quote-duplicate.js";
import {carStay,customerServiceName,hasReleasedBay,normalizeSegment,segmentLabel,stayDays} from "@autodeck/core";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Service, StudioConfig, ServiceJob, Vehicle, Customer, Booking } from "@autodeck/core";
import { Shelf, mayUseProduct } from "../../lib/product-stock.js";
import { jobHoldsBay } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { createWalkinJobSchema } from "../../schemas/job.js";
import {
  buildOccupiedInterval,
  hasConflict,
  type OccupiedInterval,
} from "../../lib/availability.js";
import { utcToLocalDate, utcToLocalTime, addDays, computeScheduleEnd } from "../../lib/schedule.js";
import { readBayTypeLocks, writeBayTypeLocks, runCapacityTransaction, cancelledHeldJobIds } from "../../lib/bay-type-lock.js";
import { isReservationBackedPending } from "@autodeck/core";
import { activeReservationsForBays } from "../../lib/bay-reservations.js";
import { calculatePrice, taxFor } from "../../lib/pricing.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { createInspectionQuote, type QuoteActor } from "@autodeck/core";
import { leadOf } from "../../lib/car-lead.js";
import { auditQuoteStep } from "../booking/serviceQuoteJourney.js";

const INSPECTION_QUOTES = "serviceQuoteJourneys";

export const createWalkinJob = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(createWalkinJobSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.walkinCreate");

  const db = getFirestore();
  const lead = await leadOf(user);
  const now = new Date();
  const nowIso = now.toISOString();

  // Studio users are scoped to their own studio — matches the same check
  // already enforced on advanceJobStatus/assignBay/createApproval.
  if (user.claims.role === "studio" && user.claims.studioId !== data.studioId) {
    throw new HttpsError("permission-denied", "Cannot create a walk-in job for a different studio.");
  }

  const [serviceSnap, configSnap, vehicleSnap, customerSnap] = await Promise.all([
    db.collection(COLLECTIONS.services()).doc(data.serviceId).get(),
    db.collection(COLLECTIONS.studioConfig()).doc(data.studioId).get(),
    db.collection(COLLECTIONS.vehicles()).doc(data.vehicleId).get(),
    db.collection(COLLECTIONS.customers()).doc(data.customerId).get(),
  ]);

  if (!serviceSnap.exists) throw new HttpsError("not-found", "Service not found.");
  if (!configSnap.exists) throw new HttpsError("not-found", "Studio not found.");
  if (!vehicleSnap.exists) throw new HttpsError("not-found", "Vehicle not found.");
  if (!customerSnap.exists) throw new HttpsError("not-found", "Customer not found.");

  const service = serviceSnap.data() as Service;
  const config = configSnap.data() as StudioConfig;
  const vehicle = vehicleSnap.data() as Vehicle;
  const customer = customerSnap.data() as Customer;

  assertTenant(user, service.tenantId);
  assertTenant(user, config.tenantId);
  assertTenant(user, vehicle.tenantId);
  assertTenant(user, customer.tenantId);
  if (vehicle.ownerId !== data.customerId) {
    throw new HttpsError("failed-precondition", "Vehicle does not belong to the given customer.");
  }

  // Size-priced work (PPF) follows the car's saved size. A different size picked at the
  // counter would change the price, so it is refused; staff correct the car first.
  const savedSize = normalizeSegment(vehicle.category);
  if (savedSize && savedSize !== normalizeSegment(data.vehicleCategory)) {
    throw new HttpsError("failed-precondition", `This car is saved as ${segmentLabel(savedSize)}. Update the car's size before starting the job.`);
  }

  if(service.customerMenu?.bookingMode)throw new HttpsError('failed-precondition','This catalogue entry is informational or coordinated offline. It cannot create a scheduled bay job.');
  if (!service.active || service.catalogueEntryKind==='enquiry') {
    throw new HttpsError("failed-precondition", "Service is not currently available.");
  }

  // Garage inspection (owner flow, 3 Dec 2026): a quote-priced car can wait in the waiting area with no bay.
  // It gets a bay only at admission (standbyBooking "admit"), which needs the customer's approved quote.
  const waiting = data.waitingArea === true;
  if (waiting && service.priceOnRequest !== true) throw new HttpsError("failed-precondition", "Only work priced by quote can wait in the waiting area. Choose a bay.");
  const bayId = data.bayId ?? "";
  // Verify the requested bay exists, is active, and matches the service's required type
  const bay = waiting ? null : config.bays.find((b) => b.id === bayId);
  if (!waiting) {
    if (!bay) throw new HttpsError("not-found", "Bay not found in studio configuration.");
    if (!bay.active) throw new HttpsError("failed-precondition", "Bay is not active.");
    if (bay.bayType !== service.requiredBayType) {
      throw new HttpsError(
        "failed-precondition",
        `Bay type '${bay.bayType}' is not compatible with service requiring '${service.requiredBayType}'.`,
      );
    }
  }

  // Server-authoritative price snapshot — same pricing engine used by createBooking.
  // Resolved once, at creation, from (service, vehicleCategory); immutable thereafter.
  const priceBreakdown = calculatePrice({
    basePrice: service.basePrice,
    serviceCategory: service.category,
    vehicleCategory: data.vehicleCategory,
    vehicleCategoryPricing: service.vehicleCategoryPricing,
    ...taxFor(config),
    currency: config.currency,
  });

  const scheduledDate = utcToLocalDate(now, config.timezone);
  // Authoritative, multi-day-aware completion instant — walk-ins aren't
  // restricted to short services, so this must use the same calculation as
  // createBooking/rescheduleBooking (single source of truth). Buffer-free —
  // matches ServiceJob.estimatedEndAt's contract.
  const estimatedEndAt = computeScheduleEnd(
    now,
    service.estimatedDurationMinutes,
    config.operatingHours,
    config.holidays,
    config.timezone,
  );
  const estimatedEndDate = utcToLocalDate(estimatedEndAt, config.timezone);
  const stay = carStay(stayDays([service]), scheduledDate, estimatedEndDate, config);
  const jobRef = db.collection(COLLECTIONS.jobs()).doc();
  const quoteBookingRef=service.priceOnRequest?db.collection(COLLECTIONS.bookings()).doc():null;

  // Capacity transaction: a closed-before-commit transaction under lock contention is retried fresh
  // (lib/bay-type-lock.ts runCapacityTransaction), so a losing concurrent walk-in still gets the clear occupied error.
  await runCapacityTransaction(db, async (tx) => {
    // Duplicate quote guard: staff cannot start a second waiting quote for the same car and item.
    if(quoteBookingRef){const open=await findOpenQuoteBooking((q)=>tx.get(q),db,{tenantId:user.claims.tenantId,customerId:data.customerId,vehicleId:data.vehicleId,serviceId:data.serviceId},Date.now());
      if(open)throw new HttpsError("already-exists",`This car already has a quote for this service: ${quoteStatusWords(open.quoteStatus)}. Open that job instead.`,{code:"quote_already_requested",bookingId:open.id,quoteStatus:open.quoteStatus});}
    const currentVehicleSnap=await tx.get(db.collection(COLLECTIONS.vehicles()).doc(data.vehicleId));
    if(!currentVehicleSnap.exists)throw new HttpsError("not-found","Vehicle not found.");
    const currentVehicle=currentVehicleSnap.data() as Vehicle;
    if(currentVehicle.tenantId!==user.claims.tenantId || currentVehicle.ownerId!==data.customerId)throw new HttpsError("permission-denied","Vehicle does not belong to this customer.");
    if(currentVehicle.deletedAt)throw new HttpsError("failed-precondition","Restore this car before starting a visit.");

    // The product comes off the shelf when the work starts; until then it is kept for this car.
    const shelf = await Shelf.read(tx, db, user.claims.tenantId, !waiting && mayUseProduct(service) ? [data.serviceId] : []), onShelf = shelf.counted(data.serviceId);
    if (shelf.mustOrder(data.serviceId)) throw new HttpsError("failed-precondition", "None on the shelf. Take half now and we order it, or ask the Office to correct the count.", { code: "must_order", serviceId: data.serviceId });

    // Waiting area: no bay is held, so only the studio-wide standby lock is touched (same lock standbyBooking uses).
    let typeLocks: Awaited<ReturnType<typeof readBayTypeLocks>> | null = null;
    let bayLockRef: FirebaseFirestore.DocumentReference | null = null;
    const standbyLockRef = waiting ? db.collection(COLLECTIONS.bayLocks()).doc(`${user.claims.tenantId}__${data.studioId}__standby`) : null;
    if (standbyLockRef) await tx.get(standbyLockRef);
    if (!waiting) {
      // Deterministic-document touch for the bay we're about to occupy — see
      // COLLECTIONS.bayLocks' doc comment for why this exists and its HONEST,
      // tested limitation (measurably reduces but does NOT fully eliminate the
      // bay race). Same pattern as createBooking.ts (Phase 5B fix — this file
      // previously had no mitigation at all for the identical race).
      // Consistent mapping inside the transaction, then the type lock before any occupancy read (lib/bay-type-lock.ts).
      const txBay = ((await tx.get(db.collection(COLLECTIONS.studioConfig()).doc(data.studioId))).data() as StudioConfig | undefined)?.bays.find((b) => b.id === bayId);
      if (!txBay || !txBay.active || txBay.bayType !== bay!.bayType) throw new HttpsError("aborted", "Studio bays changed. Reload before registering the walk-in.");
      typeLocks = await readBayTypeLocks(tx, db, user.claims.tenantId, data.studioId, [bay!.bayType]);
      bayLockRef = db
        .collection(COLLECTIONS.bayLocks())
        .doc(`${user.claims.tenantId}__${data.studioId}__${bayId}`);
      await tx.get(bayLockRef!);

      // Transactional bay check, two honest layers on ONE status-based query
      // (no scheduledDate window — a job that started weeks ago and was never
      // closed still physically holds its bay, and a date range around today
      // would miss it):
      //  1. Physical presence: any ACTIVE-status job on the bay holds it until
      //     delivered/cancelled, regardless of its scheduled interval.
      //  2. Reservations: a PENDING_VEHICLE booking whose slot still holds
      //     (jobHoldsBay) keeps its scheduled-interval conflict check, so a
      //     walk-in is not admitted over a car expected now/soon.
      const activeJobsSnap = await tx.get(
        db
          .collection(COLLECTIONS.jobs())
          .where("studioId", "==", data.studioId)
          .where("bayId", "==", bayId)
          .where("status", "in", ["PENDING_VEHICLE", "VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"]),
      );

      const bayJobs = activeJobsSnap.docs.map((d) => ({ ...(d.data() as ServiceJob), id: d.id })).filter(j=>!hasReleasedBay(j));
      const holder = bayJobs.find((j) => ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"].includes(j.status));
      if (holder) {
        throw new HttpsError(
          "resource-exhausted",
          `Bay is still occupied by job ${holder.id} (${holder.status}). Close that job or select a different bay.`,
        );
      }
      const occupied: OccupiedInterval[] = [];
      for (const job of bayJobs) {
        // A booked car that never came and whose slot has ended no longer holds the bay.
        if (job.status === "PENDING_VEHICLE" && jobHoldsBay(job, now.getTime()) && !isReservationBackedPending(job)) {
          occupied.push(buildOccupiedInterval(job.scheduledAt, job.estimatedEndAt));
        }
      }

      const heldCancelled = await cancelledHeldJobIds((q) => tx.get(q), db, data.studioId, bayId);
      if (heldCancelled.length) throw new HttpsError("resource-exhausted", `Bay is still occupied by job ${heldCancelled[0]} (cancelled, car still in the bay). Release that bay or select a different bay.`);
      // Bookings' stage reservations on this bay are planned occupancy too.
      for (const i of (await activeReservationsForBays((q) => tx.get(q), db, data.studioId, [bayId])).get(bayId) ?? []) occupied.push(i);
      if (hasConflict(now, estimatedEndAt, occupied)) {
        throw new HttpsError(
          "resource-exhausted",
          "Bay is currently occupied. Please select a different bay.",
        );
      }
    }

    const lines=[{serviceId:data.serviceId,name:customerServiceName(service.name),price:priceBreakdown.subtotal,durationMinutes:service.estimatedDurationMinutes}];
    const walkinJob: ServiceJob = {
      id: jobRef.id,
      tenantId: user.claims.tenantId,
      studioId: data.studioId,
      bookingId: quoteBookingRef?.id??null,
      customerId: data.customerId,
      vehicleId: data.vehicleId,
      serviceId: data.serviceId,
      lines,
      bayId: waiting ? "" : bayId,
      ...(onShelf ? { shelf: [data.serviceId] } : {}),
      assignedEmployeeId: null,
      ...lead,
      status: waiting ? "STANDBY" : "VEHICLE_RECEIVED",
      statusHistory: [
        {
          status: waiting ? "STANDBY" : "VEHICLE_RECEIVED",
          changedAt: nowIso,
          changedBy: user.uid,
          notes: waiting ? ["Arrived for inspection - waiting area. No bay until the quote is approved.", data.notes].filter(Boolean).join(" ") : data.notes ?? null,
        },
      ],
      ...(waiting ? { standbyArrivedAt: nowIso, standbyAdmittedAt: null } : {}),
      scheduledAt: nowIso,
      scheduledDate,
      estimatedEndAt: estimatedEndAt.toISOString(),
      estimatedEndDate,
      ...(stay ? { stay } : {}),
      estimatedDurationMinutes: service.estimatedDurationMinutes,
      studioNotes: data.notes ?? null,
      additionalWorkDelta: 0,
      priceBreakdown,
      totalAmount: priceBreakdown.total,
      paymentStatus: "unpaid",
      isWalkIn: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      sealedAt: null,
    };

    if(quoteBookingRef){const b:Booking={id:quoteBookingRef.id,tenantId:user.claims.tenantId,studioId:data.studioId,customerId:data.customerId,vehicleId:data.vehicleId,serviceId:data.serviceId,lines,vehicleCategory:data.vehicleCategory,scheduledAt:nowIso,scheduledDate,scheduledTime:utcToLocalTime(now,config.timezone),estimatedEndAt:estimatedEndAt.toISOString(),estimatedEndDate,...(stay?{stay}:{}),estimatedEndTime:utcToLocalTime(estimatedEndAt,config.timezone),durationMinutes:service.estimatedDurationMinutes,bayId:waiting?"":bayId,...(waiting?{standbyArrivedAt:nowIso,standbyAdmittedAt:null}:{}),assignedEmployeeId:lead?.assignedEmployeeId??null,status:'ACTIVE',priceOnRequest:true,quoteStatus:'requested',priceBreakdown,totalAmount:priceBreakdown.total,membershipId:null,membershipDiscountApplied:false,membershipWashUsed:false,paymentStatus:'unpaid',payMode:'studio',holdExpiresAt:null,notes:data.notes??null,idempotencyKey:'walkin-'+jobRef.id,rescheduleCount:0,confirmedAt:nowIso,cancelledAt:null,cancellationReason:null,createdAt:nowIso,updatedAt:nowIso};
      // Garage inspection (plan step 5, 11 Dec 2026): a car waiting for a quote gets one quote record, with the
      // car already here. Staff write the quote there, the office sends it, the customer says yes and books a slot.
      if(waiting){
        const actor:QuoteActor={uid:user.uid,tenantId:user.claims.tenantId,role:user.claims.role==='studio'?'staff':user.claims.role as QuoteActor['role'],studioIds:user.claims.role==='studio'&&user.claims.studioId?[user.claims.studioId]:[data.studioId]};
        const q=createInspectionQuote({id:quoteBookingRef.id,tenantId:user.claims.tenantId,studioId:data.studioId,customerId:data.customerId,scope:{serviceId:data.serviceId,productKey:service.productKey??null,vehicleId:data.vehicleId,coverage:service.name},inspectionBookingId:quoteBookingRef.id},actor,now.getTime());
        tx.create(db.collection(INSPECTION_QUOTES).doc(q.id),{...q,createdAt:nowIso,updatedAt:nowIso});
        b.inspectionQuoteId=q.id;
        auditQuoteStep(tx,user,null,q,'requested',{source:'inspection',jobId:jobRef.id});
      }
      tx.set(quoteBookingRef,b);}
    if (onShelf) shelf.hold(data.serviceId);
    shelf.write(tx, nowIso);
    tx.set(jobRef, walkinJob);
    // Write the bay lock read above — forces Firestore to detect a conflict
    // and retry a genuinely concurrent second caller racing for this bay.
    if (bayLockRef) tx.set(bayLockRef, { lastAssignedAt: nowIso });
    if (typeLocks) writeBayTypeLocks(tx, typeLocks, nowIso);
    if (standbyLockRef) tx.set(standbyLockRef, { lastAssignedAt: nowIso });
    writeAuditLog(tx, {
      action: "job.walkin_created",
      entityType: "ServiceJob",
      entityId: jobRef.id,
      user,
      studioId: data.studioId,
      after: {
        id: jobRef.id,
        bayId: waiting ? null : bayId,
        waitingArea: waiting,
        serviceId: data.serviceId,
        vehicleId: data.vehicleId,
        customerId: data.customerId,
        totalAmount: priceBreakdown.total,
      },
    });
  }, { maxAttempts: 10 });

  const created = await db.collection(COLLECTIONS.jobs()).doc(jobRef.id).get();
  return { job: created.data() as ServiceJob };
});
