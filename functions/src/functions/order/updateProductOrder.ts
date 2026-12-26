import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { AuthorizedUser } from "@autodeck/auth";
import { normalizeSegment, orderHasNoTime, orderStep, segmentLabel, type Booking, type BookingOrder, type OrderItem, type ServiceJob, type Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { activeReservationRefsForBooking, releaseReservations } from "../../lib/bay-reservations.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { Shelf } from "../../lib/product-stock.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { assertRole, assertStudio, extractUser } from "../../middleware/auth.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { moveOrderCarSchema, updateProductOrderSchema } from "../../schemas/order.js";

const stop = (message: string): never => { throw new HttpsError("failed-precondition", message); };
/** What each step can follow. "problem" is for something that already arrived. */
const AFTER: Record<string, readonly OrderItem["state"][]> = { ordered: ["to_order", "unavailable"], new_day: ["ordered"], received: ["to_order", "ordered"], unavailable: ["to_order", "ordered"], problem: ["here"] };

/** The Office moves one product of an order along. The customer hears each step, and times open when everything is here. */
export const updateProductOrder = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<{ order: BookingOrder }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  if ((request.data as { step?: unknown } | null)?.step === "car") return moveToCar(user, validate(moveOrderCarSchema, request.data));
  const data = validate(updateProductOrderSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "inventory.txn");
  const db = getFirestore(), ref = db.collection(COLLECTIONS.bookings()).doc(data.bookingId);

  return db.runTransaction(async (tx) => {
    const b = (await tx.get(ref)).data() as Booking | undefined;
    if (!b || b.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Order not found.");
    assertStudio(user, b.studioId, "Order");
    const item = b.order?.items.find((i) => i.serviceId === data.serviceId);
    if (!b.order || !item) return stop("There is no order for this on the booking.");
    if (b.status !== "CONFIRMED") stop(b.status === "PENDING" ? "The customer has not paid yet." : "This order is closed.");
    const nowIso = new Date().toISOString(), day = data.expectedDate ?? null;
    if (day && day < nowIso.slice(0, 10)) throw new HttpsError("invalid-argument", "Choose a day from today.");
    // A second tap on the same step changes nothing.
    if ((data.step === "ordered" && item.state === "ordered") || (data.step === "received" && item.state === "here") || (data.step === "unavailable" && item.state === "unavailable")) return { order: b.order };
    if (!AFTER[data.step]?.includes(item.state)) stop("This product is already past that step. Reload to see where it is.");
    const jobs = await tx.get(db.collection(COLLECTIONS.jobs()).where("bookingId", "==", b.id).limit(2)), jobDoc = jobs.docs[0], job = jobDoc?.data() as ServiceJob | undefined;
    if (jobs.size !== 1 || !jobDoc || !job) return stop("This booking needs a look before it can change.");
    if (job.status !== "PENDING_VEHICLE") stop("The car is already here for this work.");
    const shelf = await Shelf.read(tx, db, b.tenantId, [data.serviceId]);
    const reserved = data.step === "problem" && b.bayReservationIds?.length ? await activeReservationRefsForBooking(tx, db, b.id) : [];

    const state: OrderItem["state"] = data.step === "received" ? "here" : data.step === "unavailable" ? "unavailable" : "ordered";
    const { problem: _was, ...was } = item;
    const next: OrderItem = {
      ...was, state, expectedDate: data.step === "ordered" || day ? day : item.expectedDate,
      orderedAt: state === "unavailable" ? null : item.orderedAt ?? nowIso, hereAt: state === "here" ? nowIso : null, ...(data.step === "problem" ? { problem: true } : {}),
    };
    const items = b.order.items.map((i) => (i.serviceId === item.serviceId ? next : i)), noTime = orderHasNoTime(b), step = orderStep(items);
    const kept = new Set(b.shelf ?? []);
    if (data.step === "received" && shelf.counted(item.serviceId)) { shelf.arrive(item.serviceId, 1); shelf.hold(item.serviceId, true); kept.add(item.serviceId); }
    if (data.step === "problem" && kept.delete(item.serviceId)) shelf.use(item.serviceId);
    shelf.write(tx, nowIso);
    const order: BookingOrder = { step: noTime || step !== "here" ? step : "booked", items };
    // The days to pick a time count from the day everything is here. A time that was picked is given back when something has to come again.
    const wait = noTime && step === "here" ? { waitingSince: nowIso } : !noTime && order.step !== "booked" ? { waitingSince: nowIso, bayId: "", ...(reserved.length ? { bayReservationIds: [] } : {}) } : {};
    const both = { ...wait, shelf: [...kept], updatedAt: nowIso };
    tx.update(ref, { ...both, order });
    tx.update(jobDoc.ref, { ...both, ...(order.step === "booked" ? {} : { onOrder: true }) });
    releaseReservations(tx, reserved, user.uid, nowIso);
    writeAuditLog(tx, { action: "order.updated", entityType: "Booking", entityId: b.id, user, studioId: b.studioId, before: { state: item.state, expectedDate: item.expectedDate }, after: { step: data.step, orderStep: order.step, serviceId: item.serviceId, serviceName: item.name, expectedDate: next.expectedDate }, metadata: { customerId: b.customerId } });
    return { order };
  });
});

/** The product stays the same, so only a car of the same size fits. Price, money paid and the order's steps do not change. */
async function moveToCar(user: AuthorizedUser, data: { bookingId: string; vehicleId: string }): Promise<{ order: BookingOrder }> {
  await enforceRateLimit(subjectFrom(user), "inventory.txn");
  const db = getFirestore(), at = (name: string, id: string) => db.collection(name).doc(id), ref = at(COLLECTIONS.bookings(), data.bookingId);
  return db.runTransaction(async (tx) => {
    const b = (await tx.get(ref)).data() as Booking | undefined;
    if (!b || b.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Order not found.");
    assertStudio(user, b.studioId, "Order");
    if (!b.order) return stop("There is no order on this booking.");
    if (b.vehicleId === data.vehicleId) return { order: b.order };
    if (b.status !== "CONFIRMED") stop(b.status === "PENDING" ? "The customer has not paid yet." : "This order is closed.");
    const [car, jobs, pickup] = await Promise.all([tx.get(at(COLLECTIONS.vehicles(), data.vehicleId)), tx.get(db.collection(COLLECTIONS.jobs()).where("bookingId", "==", b.id).limit(2)), tx.get(at(COLLECTIONS.pickupRequests(), b.id))]);
    const v = car.data() as Vehicle | undefined, jobDoc = jobs.docs[0], job = jobDoc?.data() as ServiceJob | undefined;
    if (!v || v.tenantId !== b.tenantId || v.ownerId !== b.customerId || v.deletedAt) return stop("Pick one of this customer's cars.");
    if (jobs.size !== 1 || !jobDoc || !job || job.visitId) return stop("This booking needs a look before it can change.");
    if (job.status !== "PENDING_VEHICLE") stop("The car is already here for this work.");
    if (pickup.exists && !["DONE", "DECLINED", "CANCELLED"].includes(String(pickup.get("status")))) stop("A pickup is planned for the first car. Cancel the pickup first.");
    const size = normalizeSegment(v.category), booked = normalizeSegment(b.vehicleCategory ?? b.priceBreakdown.vehicleCategory);
    if (!size) return stop("Set this car's size first, on the customer's page.");
    if (size !== booked) stop(`The product was ordered for a ${segmentLabel(booked) ?? "different"} size. This car is ${segmentLabel(size) ?? "another size"}, so it does not fit.`);
    const now = new Date().toISOString();
    tx.update(ref, { vehicleId: v.id, vehicleSnapshot: { registrationNumber: v.registrationNumber ?? null, make: v.make ?? null, model: v.model ?? null, year: v.year ?? null, color: v.color ?? null, photoUrl: v.photoUrl ?? null }, updatedAt: now });
    tx.update(jobDoc.ref, { vehicleId: v.id, updatedAt: now });
    writeAuditLog(tx, { action: "order.updated", entityType: "Booking", entityId: b.id, user, studioId: b.studioId, before: { vehicleId: b.vehicleId }, after: { step: "car", vehicleId: v.id }, metadata: { customerId: b.customerId } });
    return { order: b.order };
  });
}
