// Studio/admin only. The customer is asked before anything costs more: a catalogue
// service (priced by the server), typed work lines (only by people who write prices),
// or a car that is another size than booked (the server works out the difference).
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { GARAGE_EXTRA_SERVICE_ID, PRICE_CHANGE_ID, bookedServiceIds, carSizeOf, isSizePriced, segmentLabel, sizeChange, type ApprovalRequest, type Booking, type ServiceJob, type Service, type VehicleCategory } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { createApprovalSchema } from "../../schemas/approval.js";
import { buildApproval } from "../../lib/approval-builder.js";
import { readConsultPaymentBinding } from "../../lib/consult-payment.js";
import { assertWritesPrices } from "../../lib/roster.js";
import { readPaidBefore } from "../../lib/extra-on-paid.js";
import { closeOldRequests } from "../../lib/unfinished-payment.js";
import { preparePriceOff, type PriceOffDone } from "../../lib/price-off.js";
import { prepareCarSize } from "../../lib/car-size.js";
import { assertPhotoPaths, assertPhotosUploaded, jobPhotoPrefix } from "../../lib/private-photos.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

export const createApproval = onCall({ region: "asia-south1", secrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"], enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");

  const data = validate(createApprovalSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "approval.create");
  const quantity = data.quantity ?? 1;

  const db = getFirestore();
  const jobSnap = await db.collection(COLLECTIONS.jobs()).doc(data.jobId).get();
  if (!jobSnap.exists) throw new HttpsError("not-found", "Job not found.");
  const job = jobSnap.data() as ServiceJob;

  assertTenant(user, job.tenantId);
  if (user.claims.role === "studio" && user.claims.studioId !== job.studioId) {
    throw new HttpsError("permission-denied", "Job belongs to a different studio.");
  }
  // A lower price is also fine after the car went home, while it is not paid yet.
  const over = (j: ServiceJob) => j.status === "CANCELLED" || (j.status === "DELIVERED" && !data.lessPaise);
  if (over(job)) {
    throw new HttpsError("failed-precondition", `Cannot request approval on a job that is ${job.status}.`);
  }

  if (data.photos?.length) {
    assertPhotoPaths(data.photos, jobPhotoPrefix(job.tenantId, job.id));
    await assertPhotosUploaded(data.photos, job.customerId);
  }

  let service: Service, size: { to: VehicleCategory; paise: number; minutes: number } | null = null;
  if (data.carSize) {
    const booked = (await Promise.all(bookedServiceIds(job).map((id) => db.collection(COLLECTIONS.services()).doc(id).get()))).flatMap((d) => (d.exists ? [{ ...(d.data() as Service), id: d.id }] : []));
    const change = sizeChange(job, booked, data.carSize), sized = booked.find((s) => isSizePriced(s.category)) ?? booked[0];
    if (!sized) throw new HttpsError("not-found", "Service not found.");
    service = sized;
    size = { to: data.carSize, ...change };
    if (size.to === carSizeOf(job)) throw new HttpsError("failed-precondition", "The car is already saved as this size.");
  } else if (data.lessPaise) {
    assertRole(user, "admin");
    service = { id: PRICE_CHANGE_ID, tenantId: job.tenantId, name: "Lower price", category: "other", basePrice: 0, vehicleCategoryPricing: [], estimatedDurationMinutes: 0, active: true } as unknown as Service;
  } else if (data.lines) {
    // Typed work, for example paint that needs work before film. Tax is added by the pricing engine.
    await assertWritesPrices(user);
    service = { id: GARAGE_EXTRA_SERVICE_ID, tenantId: job.tenantId, name: "Extra work", category: "garage", basePrice: data.lines.reduce((t, l) => t + l.amountPaise, 0), vehicleCategoryPricing: [], estimatedDurationMinutes: data.workMinutes ?? 60, active: true } as unknown as Service;
  } else {
    const serviceSnap = await db.collection(COLLECTIONS.services()).doc(data.serviceId!).get();
    if (!serviceSnap.exists) throw new HttpsError("not-found", "Service not found.");
    service = serviceSnap.data() as Service;
    assertTenant(user, service.tenantId);
    if (!service.active || service.catalogueEntryKind==='enquiry') throw new HttpsError("failed-precondition", "Service is not active.");
  }

  const now = new Date().toISOString();
  const ref = db.collection(COLLECTIONS.approvals()).doc();

  // Server-authoritative price snapshot — never trust a client-supplied
  // final price. Built once here so it's identical to what's persisted.
  const built = buildApproval({
    id: ref.id,
    job,
    service,
    quantity,
    reason: data.reason ?? "",
    requestedBy: user.uid,
    createdAt: now,
  });
  const approval: ApprovalRequest = data.lessPaise ? { ...built, reason: data.reason ?? "The studio gave a lower price.", unitPrice: -data.lessPaise, priceImpact: -data.lessPaise, newTotal: job.totalAmount - data.lessPaise } : size ? {
    ...built, serviceName: `${segmentLabel(size.to) ?? "New"} size`, reason: data.reason ?? `Booked as ${segmentLabel(carSizeOf(job)) ?? "another size"}. The right size is ${segmentLabel(size.to) ?? "another one"}.`,
    carSize: size.to, unitPrice: size.paise, priceImpact: size.paise, timeImpactMinutes: Math.max(0, size.minutes), newTotal: job.totalAmount + size.paise,
  } : built;
  if (data.photos?.length) approval.photos = data.photos;
  // The customer is only asked when it costs more. The same price or a lower one is saved at once.
  const asks = !data.lessPaise && (!size || size.paise > 0);
  if (size && size.paise < 0) await assertWritesPrices(user);
  if (data.lines) approval.lines = data.lines.map((l) => ({ kind: l.kind, label: l.label, amountPaise: l.amountPaise }));

  if (data.lessPaise) await closeOldRequests(db, job, user);
  const off = await db.runTransaction(async (tx): Promise<PriceOffDone | null> => {
    const current=(await tx.get(jobSnap.ref)).data() as ServiceJob;
    if(!current||current.tenantId!==job.tenantId||current.customerId!==job.customerId||current.studioId!==job.studioId||current.totalAmount!==job.totalAmount||over(current))throw new HttpsError("failed-precondition","The job changed. Review it before requesting work.");
    const booking=current.bookingId?(await tx.get(db.collection(COLLECTIONS.bookings()).doc(current.bookingId))).data():undefined;
    try{await readConsultPaymentBinding(db,tx,current,booking);}catch{throw new HttpsError("failed-precondition","Approve the original booking quote before requesting additional work.");}
    // Paid in full when booking is fine: the extra is paid on top. A settled bill is not.
    if (asks) await readPaidBefore(tx, db, current, booking as Booking | undefined);
    if (size) {
      if (carSizeOf(current) !== carSizeOf(job)) throw new HttpsError("failed-precondition", "The job changed. Review it before requesting work.");
      const waiting = (await tx.get(db.collection(COLLECTIONS.approvals()).where("jobId", "==", job.id).limit(101))).docs.some((d) => { const a = d.data() as ApprovalRequest; return a.status === "pending" && a.carSize; });
      if (waiting) throw new HttpsError("failed-precondition", "The customer was already asked about the size.");
      if (!asks) {
        const saveSize = await prepareCarSize(tx, db, current, size.to, now);
        const lower = size.paise < 0 ? await preparePriceOff(tx, db, user, current, booking as Booking | undefined, approval, "Smaller car", now) : null;
        saveSize();
        const done = lower?.() ?? null;
        writeAuditLog(tx, { action: "job.size_corrected", entityType: "ServiceJob", entityId: job.id, user, studioId: job.studioId, before: { carSize: carSizeOf(job) }, after: { carSize: size.to } });
        return done;
      }
    }
    if (!asks) return (await preparePriceOff(tx, db, user, current, booking as Booking | undefined, approval, approval.reason, now))();
    // A pending extra is not work consent, but the car is no longer ready
    // to leave while its scope is awaiting a customer decision.
    if(!size&&current.status==="READY_FOR_DELIVERY")tx.update(jobSnap.ref,{status:"QUALITY_CHECK",statusHistory:[...current.statusHistory,{status:"QUALITY_CHECK",changedAt:now,changedBy:user.uid,notes:null}],updatedAt:now});
    tx.set(ref, approval);
    writeAuditLog(tx, {
      action: "approval.created",
      entityType: "ApprovalRequest",
      entityId: ref.id,
      user,
      studioId: job.studioId,
      after: { jobId: job.id, serviceName: approval.serviceName, priceImpact: approval.priceImpact, newTotal: approval.newTotal },
    });
    return null;
  });

  return { approvalId: ref.id, asked: asks, ...(off ? { lessPaise: off.offPaise, refundPaise: off.refundPaise, ...(off.removalId ? { removalId: off.removalId } : {}) } : {}) };
});
