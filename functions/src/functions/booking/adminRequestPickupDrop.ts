// Admin asks for pickup and/or drop on a customer's open booking, on the customer's behalf (the customer asked by phone or in person).
// A request only, like the customer's own: the studio confirms or declines it. No location pin and no quote, so the fee stays unknown
// and the studio agrees distance and fee by phone, then sets it on the Pickups page. Nothing is charged here.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { z } from "zod";
import type { Booking } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { readVisitTransport } from "../../lib/visit-transport.js";

const schema = z.object({
  customerId: z.string().min(1),
  bookingId: z.string().min(1),
  kind: z.enum(["pickup", "drop", "both"]),
  address: z.string().trim().min(8).max(300),
  requestedPickupTime: z.string().trim().max(100).optional(),
  requestedDropTime: z.string().trim().max(100).optional(),
  note: z.string().trim().max(300).optional(),
}).strict();

export const adminRequestPickupDrop = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin", "superadmin");
  const data = validate(schema, request.data);
  await enforceRateLimit(subjectFrom(user), "pickup.request");
  const db = getFirestore();
  const bookingRef = db.collection(COLLECTIONS.bookings()).doc(data.bookingId);
  const ref = db.collection(COLLECTIONS.pickupRequests()).doc(data.bookingId);
  const now = new Date().toISOString();
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(bookingRef);
    if (!snap.exists) throw new HttpsError("not-found", "Booking not found.");
    const booking = snap.data() as Booking;
    assertTenant(user, booking.tenantId);
    if (booking.customerId !== data.customerId) throw new HttpsError("permission-denied", "That booking belongs to a different customer.");
    if (["CANCELLED", "COMPLETED", "EXPIRED", "NO_SHOW"].includes(booking.status)) throw new HttpsError("failed-precondition", "This booking is closed, so pickup and drop cannot be requested.");
    const shared = await readVisitTransport(tx, db, booking);
    if (shared && (shared.state === "cancelled" || (["pickup", "both"].includes(data.kind) && shared.members.some((m) => m.job.status !== "PENDING_VEHICLE")))) {
      throw new HttpsError("failed-precondition", "The car is already with this visit. Request the drop only or review the visit.");
    }
    const existing = await tx.get(ref);
    if (existing.exists && (existing.data() as { status: string }).status !== "DECLINED") throw new HttpsError("already-exists", "A pickup request is already open for this booking.");
    const doc = {
      id: ref.id,
      tenantId: booking.tenantId,
      studioId: booking.studioId,
      bookingId: data.bookingId,
      customerId: booking.customerId,
      kind: data.kind,
      address: data.address,
      preferredTime: "",
      requestedPickupTime: data.requestedPickupTime ?? "",
      requestedDropTime: data.requestedDropTime ?? "",
      note: data.note ?? "",
      distanceKm: null,
      roadMeters: null,
      quoteId: null,
      feePaise: null,
      status: "REQUESTED" as const,
      staffNote: "",
      agreedPickupAt: null,
      agreedDropAt: null,
      requestedByOffice: { by: user.uid, at: now },
      createdAt: now,
      updatedAt: now,
    };
    if (shared && !shared.visit.transportJobId) tx.update(shared.ref, { transportJobId: shared.jobId, updatedAt: now });
    tx.set(ref, { ...doc, ...(shared ? { visitId: shared.visit.id, jobId: shared.jobId } : {}) });
    writeAuditLog(tx, { action: "pickup.requested_by_office", entityType: "PickupRequest", entityId: ref.id, user, studioId: booking.studioId, after: { kind: data.kind, customerId: booking.customerId }, metadata: { onBehalfOfCustomerId: booking.customerId } });
    return { requestId: ref.id };
  });
});
