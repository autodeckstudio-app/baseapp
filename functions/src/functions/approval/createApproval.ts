// Studio/admin only. The additional work is always an existing catalogue
// Service selected by staff — never a free-typed price — so the price is
// always computed by the same pricing engine used for bookings, never
// trusted from the client (Phase 3 requirement).
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { GARAGE_EXTRA_SERVICE_ID, type ServiceJob, type Service } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { createApprovalSchema } from "../../schemas/approval.js";
import { buildApproval } from "../../lib/approval-builder.js";
import { readConsultPaymentBinding } from "../../lib/consult-payment.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

export const createApproval = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin", "superadmin");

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
  if (job.status === "DELIVERED" || job.status === "CANCELLED") {
    throw new HttpsError("failed-precondition", `Cannot request approval on a job that is ${job.status}.`);
  }

  let service: Service;
  if (data.lines) {
    // Typed garage extras: only on jobs priced by quote. Price = sum of lines, tax added by the pricing engine.
    const b = job.bookingId ? (await db.collection(COLLECTIONS.bookings()).doc(job.bookingId).get()).data() : undefined;
    if (b?.["priceOnRequest"] !== true) throw new HttpsError("failed-precondition", "Typed extra work is only for garage cars priced by quote.");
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
  const approval = buildApproval({
    id: ref.id,
    job,
    service,
    quantity,
    reason: data.reason,
    requestedBy: user.uid,
    createdAt: now,
  });
  if (data.lines) approval.lines = data.lines.map((l) => ({ kind: l.kind, label: l.label, amountPaise: l.amountPaise }));

  await db.runTransaction(async (tx) => {
    // Financial integrity guard: no existing architecture supports charging
    // an additional amount once a payment is already in flight or settled
    // for this job — no recharge/refund model exists, and none is invented
    // here (Phase 3 explicit scope boundary — see HANDOFF).
    const current=(await tx.get(jobSnap.ref)).data() as ServiceJob;
    if(!current||current.tenantId!==job.tenantId||current.customerId!==job.customerId||current.studioId!==job.studioId||current.totalAmount!==job.totalAmount||current.status==="DELIVERED"||current.status==="CANCELLED")throw new HttpsError("failed-precondition","The job changed. Review it before requesting work.");
    const booking=current.bookingId?(await tx.get(db.collection(COLLECTIONS.bookings()).doc(current.bookingId))).data():undefined;
    try{await readConsultPaymentBinding(db,tx,current,booking);}catch{throw new HttpsError("failed-precondition","Approve the original booking quote before requesting additional work.");}
    const inFlight = await tx.get(
      db
        .collection(COLLECTIONS.payments())
        .where("jobId", "==", data.jobId)
        .where("status", "in", ["pending", "processing", "completed"])
        .limit(1),
    );
    if (!inFlight.empty) {
      throw new HttpsError(
        "failed-precondition",
        "Cannot request additional-work approval once payment has been initiated or completed for this job.",
      );
    }

    // A pending extra is not work consent, but the car is no longer ready
    // to leave while its scope is awaiting a customer decision.
    if(current.status==="READY_FOR_DELIVERY")tx.update(jobSnap.ref,{status:"QUALITY_CHECK",statusHistory:[...current.statusHistory,{status:"QUALITY_CHECK",changedAt:now,changedBy:user.uid,notes:null}],updatedAt:now});
    tx.set(ref, approval);
    writeAuditLog(tx, {
      action: "approval.created",
      entityType: "ApprovalRequest",
      entityId: ref.id,
      user,
      studioId: job.studioId,
      after: { jobId: job.id, serviceName: service.name, priceImpact: approval.priceImpact, newTotal: approval.newTotal },
    });
  });

  return { approvalId: ref.id };
});
