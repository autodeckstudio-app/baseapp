import{assertConnectedVisitRuntime}from'../../lib/connected-visit-release.js';
import {prepareApprovedExtraWork} from '../../lib/approved-extra-work.js';
// Customer only. The sole state transition a customer can drive:
// PENDING -> APPROVED or PENDING -> REJECTED, on their own approval only.
// Approving increments ServiceJob.additionalWorkDelta/totalAmount — the
// original Booking/Job priceBreakdown snapshot is never rewritten
// (doc06 §6.4 Rule 1). Rejecting authorizes nothing; original work
// continues unaffected.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { hasPlannedEnd, type ApprovalRequest, type ServiceJob, type StudioConfig } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import {
  extractCustomerUser,
  assertRole,
  assertTenant,
} from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { respondToApprovalSchema } from "../../schemas/approval.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { readConsultPaymentBinding } from "../../lib/consult-payment.js";
import { computeScheduleEnd, utcToLocalDate } from "../../lib/schedule.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

export const respondToApproval = onCall(
  { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() },
  async (request) => {
    const user = extractCustomerUser(request);
    assertRole(user, "customer");

    const data = validate(respondToApprovalSchema, request.data);
    await enforceRateLimit(subjectFrom(user), "approval.respond");
    const db = getFirestore();
    const customerId = await requireCustomerDocId(
      db,
      COLLECTIONS.customers(),
      user.claims.tenantId,
      user.uid,
    );
    const approvalRef = db
      .collection(COLLECTIONS.approvals())
      .doc(data.approvalId);

    let expired = false;

    await db.runTransaction(async (tx) => {
      const approvalSnap = await tx.get(approvalRef);
      if (!approvalSnap.exists)
        throw new HttpsError("not-found", "Approval not found.");
      const approval = approvalSnap.data() as ApprovalRequest;

      assertTenant(user, approval.tenantId);
      if (approval.customerId !== customerId) {
        throw new HttpsError(
          "permission-denied",
          "Cannot respond to another customer's approval.",
        );
      }
      if (approval.status !== "pending") {
        throw new HttpsError(
          "failed-precondition",
          `Approval is already ${approval.status} and cannot be changed.`,
        );
      }

      const now = new Date();
      const nowIso = now.toISOString();

      if (new Date(approval.expiresAt).getTime() < now.getTime()) {
        // Lazily flip to expired rather than silently processing a stale
        // decision. Cannot also throw here — a thrown transaction discards
        // all staged writes — so we flag it and throw after commit instead.
        tx.update(approvalRef, { status: "expired" });
        writeAuditLog(tx, {
          action: "approval.expired",
          entityType: "ApprovalRequest",
          entityId: approval.id,
          user,
          studioId: approval.studioId,
          before: { status: "pending" },
          after: { status: "expired" },
        });
        expired = true;
        return;
      }

      const jobRef = db.collection(COLLECTIONS.jobs()).doc(approval.jobId);
      const jobSnap = await tx.get(jobRef);
      if (!jobSnap.exists) throw new HttpsError("not-found", "Job not found.");
      const job = jobSnap.data() as ServiceJob;
      if(data.decision === "approved" && job.offlineSettlement)throw new HttpsError("failed-precondition","Actual receipts already exist. Contact the office before changing the agreed total.");

      // The underlying job (or its booking) may have been cancelled while this
      // approval was still pending — there is nothing left to authorize.
      // Studio/admin can still resolve the orphaned request via cancelApproval;
      // the customer cannot approve/reject a decision that no longer applies.
      if (job.status === "CANCELLED" || job.status === "DELIVERED") {
        throw new HttpsError(
          "failed-precondition",
          "This visit is closed. Approval no longer applies.",
        );
      }

      if (
        job.id !== approval.jobId ||
        job.customerId !== customerId ||
        job.tenantId !== approval.tenantId ||
        job.studioId !== approval.studioId
      )
        throw new HttpsError(
          "failed-precondition",
          "The approved work scope changed.",
        );
      if (data.decision === "approved") {
        const profile = (
          await tx.get(db.collection(COLLECTIONS.customers()).doc(customerId))
        ).data();
        if (
          !profile ||
          profile["authUid"] !== user.uid ||
          profile["tenantId"] !== approval.tenantId ||
          profile["deletedAt"]
        )
          throw new HttpsError(
            "failed-precondition",
            "Customer identity needs review.",
          );
        const booking = job.bookingId
          ? (
              await tx.get(
                db.collection(COLLECTIONS.bookings()).doc(job.bookingId),
              )
            ).data()
          : undefined;
        const binding = await readConsultPaymentBinding(db, tx, job, booking);

        // Re-checked at decision time too — a payment could have been
        // initiated after the request was created (no recharge/refund model
        // exists to reconcile that; see createApproval.ts and HANDOFF).
        const inFlight = await tx.get(
          db
            .collection(COLLECTIONS.payments())
            .where("jobId", "==", approval.jobId)
            .where("status", "in", ["pending", "processing", "completed"])
            .limit(1),
        );
        if (!inFlight.empty) {
          throw new HttpsError(
            "failed-precondition",
            "This job now has a payment in progress — contact the studio to authorize this work.",
          );
        }

        if(job.settlementKind==='membership_covered'&&job.visitId)assertConnectedVisitRuntime();
        // Agreed extra work takes time, so the ready time the customer sees moves with it. A car that stays to dry
        // keeps its go-home day, and a shared visit is timed as one plan.
        const config = approval.timeImpactMinutes > 0 && !job.visitId && !job.stay && hasPlannedEnd(job)
          ? ((await tx.get(db.collection(COLLECTIONS.studioConfig()).doc(job.studioId))).data() as StudioConfig | undefined)
          : undefined;
        const readyAt = config
          ? computeScheduleEnd(new Date(Math.max(now.getTime(), Date.parse(job.estimatedEndAt))), approval.timeImpactMinutes, config.operatingHours, config.holidays, config.timezone)
          : null;
        const extraWork = await prepareApprovedExtraWork(tx, db, job, approval);
        if (binding) {
          if (
            !Number.isSafeInteger(approval.priceImpact) ||
            !Number.isSafeInteger(job.totalAmount + approval.priceImpact) ||
            job.totalAmount + approval.priceImpact <= 0
          )
            throw new HttpsError(
              "failed-precondition",
              "The approved amount needs office review.",
            );
          if(approval.priceImpact!==0)tx.create(db.collection(COLLECTIONS.consultApprovedDeltas()).doc(approval.id), {
            approvalId: approval.id,
            jobId: job.id,
            tenantId: job.tenantId,
            customerId,
            quoteHash: binding.quoteHash,
            amountPaise: approval.priceImpact,
            approvedByCustomerId: customerId,
            approvedAt: nowIso,
          });
        }
        tx.update(jobRef, {
          ...(["READY_FOR_DELIVERY","QUALITY_CHECK"].includes(job.status)?{status:"IN_PROGRESS",statusHistory:[...job.statusHistory,{status:"IN_PROGRESS",changedAt:nowIso,changedBy:user.uid,notes:null}]}:{}),
          ...(job.settlementKind==='membership_covered'&&job.visitId&&approval.priceImpact>0?{paymentStatus:'unpaid'}:{}),
          additionalWorkDelta: job.additionalWorkDelta + approval.priceImpact,
          totalAmount: job.totalAmount + approval.priceImpact,
          ...(config && readyAt ? { estimatedEndAt: readyAt.toISOString(), estimatedEndDate: utcToLocalDate(readyAt, config.timezone) } : {}),
          updatedAt: nowIso,
        });
        if(extraWork){tx.set(extraWork.ref,extraWork.snapshot);tx.create(extraWork.historyRef,extraWork.snapshot);}
        tx.update(approvalRef, {
          status: "approved",
          respondedAt: nowIso,
          respondedBy: user.uid,
        });
        writeAuditLog(tx, {
          action: "approval.approved",
          entityType: "ApprovalRequest",
          entityId: approval.id,
          user,
          studioId: approval.studioId,
          before: { status: "pending", jobTotalAmount: job.totalAmount },
          after: {
            status: "approved",
            jobTotalAmount: job.totalAmount + approval.priceImpact,
          },
        });
      } else {
        tx.update(approvalRef, {
          status: "rejected",
          respondedAt: nowIso,
          respondedBy: user.uid,
        });
        writeAuditLog(tx, {
          action: "approval.rejected",
          entityType: "ApprovalRequest",
          entityId: approval.id,
          user,
          studioId: approval.studioId,
          before: { status: "pending" },
          after: { status: "rejected" },
        });
      }
    });

    if (expired)
      throw new HttpsError("failed-precondition", "This approval has expired.");
    return { approvalId: data.approvalId, decision: data.decision };
  },
);
