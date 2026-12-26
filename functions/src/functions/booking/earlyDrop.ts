// Bring it the evening before (core early-drop.ts). The customer, the team or the office plans it; the team takes the car in
// that evening. The booking keeps its own time and bay: nothing about the price, the payment or the bay changes here.
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { cameBeforeItsDay, earlyDropFor, type Booking, type ServiceJob, type StudioConfig } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { assertStudio, assertTenant, extractCustomerUser, extractUser } from "../../middleware/auth.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { earlyDropSchema } from "../../schemas/booking.js";
import { bookingKinds } from "../../lib/booking-kinds.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { utcToLocalDate } from "../../lib/schedule.js";

const fail = (m: string): never => { throw new HttpsError("failed-precondition", m); };

export const earlyDrop = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<{ dropOffDay: string | null; droppedOffAt: string | null }> => {
  const data = validate(earlyDropSchema, request.data);
  const user = data.customerContext ? extractCustomerUser(request) : extractUser(request);
  await enforceRateLimit(subjectFrom(user), "booking.earlyDrop");
  const isCustomer = user.claims.role === "customer";
  if (data.step === "here" && isCustomer) throw new HttpsError("permission-denied", "The studio takes the car in.");

  const db = getFirestore(), ref = db.collection(COLLECTIONS.bookings()).doc(data.bookingId);
  const customerId = isCustomer ? await requireCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid) : null;
  return db.runTransaction(async (tx) => {
    const b = (await tx.get(ref)).data() as Booking | undefined;
    if (!b) throw new HttpsError("not-found", "Booking not found.");
    assertTenant(user, b.tenantId);
    if (isCustomer && b.customerId !== customerId) throw new HttpsError("permission-denied", "This booking belongs to someone else.");
    if (!isCustomer) assertStudio(user, b.studioId, "Booking");
    const job = (await tx.get(db.collection(COLLECTIONS.jobs()).where("bookingId", "==", b.id).limit(5))).docs.find((d) => (d.data() as ServiceJob).status !== "CANCELLED");
    const config = (await tx.get(db.collection(COLLECTIONS.studioConfig()).doc(b.studioId))).data() as StudioConfig | undefined;
    if (!config || config.tenantId !== b.tenantId) return fail("Studio not found.");
    const kinds = await bookingKinds(db, b, (r) => tx.get(r)), at = new Date(), now = at.toISOString();
    const was = { dropOffDay: b.dropOffDay ?? null, droppedOffAt: b.droppedOffAt ?? null };

    if (data.step === "here") {
      if (b.droppedOffAt) return was;
      if (b.status !== "CONFIRMED" || !job || !cameBeforeItsDay(job.data() as ServiceJob, utcToLocalDate(at, config.timezone))) return fail("This car can go straight to its bay.");
      const next = { droppedOffAt: now, updatedAt: now };
      tx.update(ref, next); tx.update(job.ref, next);
      writeAuditLog(tx, { action: "booking.dropped_off", entityType: "Booking", entityId: b.id, user, studioId: b.studioId, after: { scheduledDate: b.scheduledDate } });
      return { ...was, droppedOffAt: now };
    }
    const drop = data.step === "plan" ? earlyDropFor(b, kinds, config, at.getTime()) : null;
    if (data.step === "plan" && !drop) return fail("This visit cannot come in early. Bring it at its booked time.");
    if (b.droppedOffAt) return fail("The car is already here.");
    const dropOffDay = drop?.day ?? null;
    if (dropOffDay === was.dropOffDay) return was;
    tx.update(ref, { dropOffDay, updatedAt: now });
    if (job) tx.update(job.ref, { dropOffDay, updatedAt: now });
    writeAuditLog(tx, { action: "booking.drop_off_planned", entityType: "Booking", entityId: b.id, user, studioId: b.studioId, before: { dropOffDay: was.dropOffDay }, after: { dropOffDay } });
    return { ...was, dropOffDay };
  });
});
