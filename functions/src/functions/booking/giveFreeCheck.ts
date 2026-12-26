// A finish that needs another look: the Office gives a free check for work already done. It is a booking at zero without a
// time, tied to the first job. The customer (or the Office for them) picks the time, like any booking that waits for one.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { customerServiceName, rulesInForce, type Booking, type Customer, type PriceBreakdown, type Service, type ServiceJob, type StudioConfig, type Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { computeScheduleEnd, utcToLocalDate, utcToLocalTime } from "../../lib/schedule.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { assertRole, assertStudio, extractUser } from "../../middleware/auth.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { giveFreeCheckSchema } from "../../schemas/booking.js";

const stop = (message: string): never => { throw new HttpsError("failed-precondition", message); };

export const giveFreeCheck = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<{ bookingId: string }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(giveFreeCheckSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "booking.create");
  const db = getFirestore(), at = (name: string, id: string) => db.collection(name).doc(id);
  const firstRef = at(COLLECTIONS.jobs(), data.jobId), bookingRef = db.collection(COLLECTIONS.bookings()).doc(), jobRef = db.collection(COLLECTIONS.jobs()).doc();

  return db.runTransaction(async (tx) => {
    const first = (await tx.get(firstRef)).data() as ServiceJob | undefined;
    if (!first || first.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Visit not found.");
    assertStudio(user, first.studioId, "Job");
    if (first.status !== "DELIVERED") stop("The car has not gone home yet. Send the work back instead.");
    if (first.freeCheck) {
      const open = (await tx.get(at(COLLECTIONS.bookings(), first.freeCheck.bookingId))).data() as Booking | undefined;
      if (open && !["COMPLETED", "CANCELLED", "EXPIRED"].includes(open.status)) return { bookingId: open.id };
    }
    const line = first.lines?.find((l) => l.serviceId === data.serviceId);
    if (!line && first.serviceId !== data.serviceId) stop("That service was not part of this visit.");
    const [serviceDoc, vehicleDoc, customerDoc, configDoc] = await tx.getAll(at(COLLECTIONS.services(), data.serviceId), at(COLLECTIONS.vehicles(), first.vehicleId), at(COLLECTIONS.customers(), first.customerId), at(COLLECTIONS.studioConfig(), first.studioId));
    const service = serviceDoc?.data() as Service | undefined, vehicle = vehicleDoc?.data() as Vehicle | undefined, config = configDoc?.data() as StudioConfig | undefined;
    if (!service || !config || service.tenantId !== first.tenantId) throw new HttpsError("not-found", "Service not found.");
    if (!vehicle || vehicle.deletedAt || vehicle.ownerId !== first.customerId) return stop("This car is no longer with this customer.");
    if (!customerDoc?.exists || (customerDoc.data() as Customer & { deletedAt?: string | null }).deletedAt) return stop("This customer's account is closed.");

    const now = new Date(), nowIso = now.toISOString(), name = `Free check, ${line?.name ?? customerServiceName(service.name)}`;
    // Only a place holder: it has no time until one is picked.
    const end = computeScheduleEnd(now, data.minutes, config.operatingHours, config.holidays, config.timezone), today = utcToLocalDate(now, config.timezone), endDate = utcToLocalDate(end, config.timezone);
    const priceBreakdown: PriceBreakdown = { ...first.priceBreakdown, basePrice: 0, subtotal: 0, tax: 0, total: 0, membershipDiscount: null, addOns: [] };
    const shared = {
      tenantId: first.tenantId, studioId: first.studioId, customerId: first.customerId, vehicleId: first.vehicleId, serviceId: data.serviceId, checkOf: first.id,
      lines: [{ serviceId: data.serviceId, name, price: 0, durationMinutes: data.minutes, category: String(service.category) }], priceBreakdown, totalAmount: 0, paymentStatus: "unpaid" as const,
      scheduledAt: nowIso, scheduledDate: today, estimatedEndAt: end.toISOString(), estimatedEndDate: endDate, bayId: "", waitingSince: nowIso, assignedEmployeeId: null, createdAt: nowIso, updatedAt: nowIso,
    };
    const booking: Booking = {
      ...shared, id: bookingRef.id, status: "CONFIRMED", payMode: "studio", holdExpiresAt: null, vehicleCategory: vehicle.category ?? first.priceBreakdown.vehicleCategory,
      vehicleSnapshot: { registrationNumber: vehicle.registrationNumber ?? null, make: vehicle.make ?? null, model: vehicle.model ?? null, year: vehicle.year ?? null, color: vehicle.color ?? null, photoUrl: vehicle.photoUrl ?? null },
      scheduledTime: utcToLocalTime(now, config.timezone), estimatedEndTime: utcToLocalTime(end, config.timezone), durationMinutes: data.minutes,
      membershipId: null, membershipDiscountApplied: false, membershipWashUsed: false, cancelCategories: [String(service.category)], bookingRules: rulesInForce(config),
      notes: null, idempotencyKey: `check-${first.id}-${bookingRef.id}`, rescheduleCount: 0, confirmedAt: nowIso, cancelledAt: null, cancellationReason: null,
    };
    const job: ServiceJob = {
      ...shared, id: jobRef.id, bookingId: booking.id, status: "PENDING_VEHICLE", statusHistory: [{ status: "PENDING_VEHICLE", changedAt: nowIso, changedBy: user.uid, notes: null }],
      estimatedDurationMinutes: data.minutes, studioNotes: null, additionalWorkDelta: 0, isWalkIn: false, sealedAt: null,
    };
    tx.set(bookingRef, booking);
    tx.set(jobRef, job);
    tx.update(firstRef, { freeCheck: { bookingId: booking.id, at: nowIso }, updatedAt: nowIso });
    writeAuditLog(tx, { action: "booking.created", entityType: "Booking", entityId: booking.id, user, studioId: first.studioId, after: { id: booking.id, serviceId: data.serviceId, checkOf: first.id, totalAmount: 0, status: "CONFIRMED" }, metadata: { onBehalfOf: first.customerId } });
    return { bookingId: booking.id };
  });
});
