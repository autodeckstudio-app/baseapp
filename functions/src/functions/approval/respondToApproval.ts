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
import type { ApprovalRequest, ServiceJob } from "@autodeck/core";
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
import { applyPriceEdit } from "../../lib/job-price-override.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { readConsultPaymentBinding } from "../../lib/consult-payment.js";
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
      // A price_raise approval is the customer acknowledgement of a raise
      // after they already paid part of the bill - receipts are expected.
      const isPriceRaise = (approval as ApprovalRequest).kind === "price_raise";
      if(data.decision === "approved" && job.offlineSettlement && !isPriceRaise)throw new HttpsError("failed-precondition","Actual receipts already exist. Contact the office before changing the agreed total.");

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

        if (isPriceRaise) {
          // Apply the acknowledged raise: re-run every money guard against
          // the CURRENT state (receipts may have grown while waiting), then
          // reprice the job. No extra work line, no status change.
          const settlement = (job as ServiceJob & { offlineSettlement?: { appliedPaise?: number; officeReturnDuePaise?: number; receiptCount?: number } }).offlineSettlement;
          if (!settlement || typeof settlement.appliedPaise !== "number" || settlement.appliedPaise <= 0)
            throw new HttpsError("failed-precondition", "The paid amount could not be verified. Contact the office.");
          const receipts = await tx.get(db.collection("offlineReceipts").where("jobId", "==", job.id).limit(101));
          if (receipts.size > 100 || receipts.size !== settlement.receiptCount)
            throw new HttpsError("failed-precondition", "Receipt history needs office review.");
          let applied = 0, excess = 0;
          for (const r of receipts.docs) {
            const v = r.data();
            if (v["tenantId"] !== job.tenantId || v["studioId"] !== job.studioId || v["customerId"] !== job.customerId || v["bookingId"] !== job.bookingId)
              throw new HttpsError("failed-precondition", "Receipt history needs office review.");
            if (!Number.isSafeInteger(v["appliedPaise"]) || !Number.isSafeInteger(v["officeReturnDuePaise"]))
              throw new HttpsError("failed-precondition", "Receipt history needs office review.");
            applied += v["appliedPaise"]; excess += v["officeReturnDuePaise"];
          }
          if (applied !== settlement.appliedPaise || excess !== 0 || settlement.officeReturnDuePaise !== 0)
            throw new HttpsError("failed-precondition", "Receipt balance needs office review.");
          const invoices = await tx.get(db.collection("invoices").where("jobId", "==", job.id).limit(3));
          if (!invoices.empty) throw new HttpsError("failed-precondition", "This job already has an invoice. The price can no longer change.");
          const jobApprovals = (await tx.get(db.collection(COLLECTIONS.approvals()).where("jobId", "==", job.id).limit(101))).docs
            .map((d) => ({ ...(d.data() as ApprovalRequest), id: d.id }))
            .filter((a) => a.id !== approval.id);
          const edit = approval.priceEdit ?? {};
          let result;
          try {
            result = applyPriceEdit(job, jobApprovals, {
              ...(edit.mainPaise !== undefined ? { mainPaise: edit.mainPaise } : {}),
              ...(edit.addOns !== undefined ? { addOns: edit.addOns } : {}),
            });
          }
          catch (e) { throw new HttpsError("failed-precondition", e instanceof Error ? e.message : "Price change not allowed."); }
          if (result.totalAmount <= job.totalAmount)
            throw new HttpsError("failed-precondition", "The job price already changed. Contact the office.");
          if (result.totalAmount <= settlement.appliedPaise)
            throw new HttpsError("failed-precondition", "The new total must be more than the amount already paid.");
          const bookingNow = job.bookingId
            ? (await tx.get(db.collection(COLLECTIONS.bookings()).doc(job.bookingId))).data()
            : undefined;
          if (job.bookingId && !bookingNow) throw new HttpsError("failed-precondition", "Booking could not be verified.");
          if (bookingNow) {
            const bpb = bookingNow["priceBreakdown"] as { total?: number } | undefined;
            if (bookingNow["tenantId"] !== job.tenantId || bookingNow["customerId"] !== job.customerId || bpb?.total !== job.priceBreakdown.total || bookingNow["totalAmount"] !== job.priceBreakdown.total)
              throw new HttpsError("failed-precondition", "Booking could not be verified.");
          }
          tx.update(jobRef, {
            priceBreakdown: result.priceBreakdown,
            totalAmount: result.totalAmount,
            additionalWorkDelta: result.additionalWorkDelta,
            ...(result.lines ? { lines: result.lines } : {}),
            updatedAt: nowIso,
          });
          if (job.bookingId && bookingNow) {
            const bLines = bookingNow["lines"];
            tx.update(db.collection(COLLECTIONS.bookings()).doc(job.bookingId!), {
              priceBreakdown: result.priceBreakdown,
              totalAmount: result.priceBreakdown.total,
              ...(Array.isArray(bLines) && result.lines ? { lines: result.lines } : {}),
              updatedAt: nowIso,
            });
          }
          tx.update(approvalRef, {
            status: "approved",
            respondedAt: nowIso,
            respondedBy: user.uid,
            newTotal: result.totalAmount,
            priceImpact: result.totalAmount - job.totalAmount,
            unitPrice: result.totalAmount - job.totalAmount,
          });
          writeAuditLog(tx, {
            action: "approval.approved",
            entityType: "ApprovalRequest",
            entityId: approval.id,
            user,
            studioId: approval.studioId,
            before: { status: "pending", jobTotalAmount: job.totalAmount },
            after: { status: "approved", jobTotalAmount: result.totalAmount },
          });
          writeAuditLog(tx, {
            action: "job.price_overridden",
            entityType: "ServiceJob",
            entityId: job.id,
            user,
            studioId: job.studioId,
            before: { totalAmount: job.totalAmount },
            after: { totalAmount: result.totalAmount },
            metadata: {
              reason: approval.reason,
              changes: result.changes,
              mode: "raise_after_partial_payment",
              customerAcknowledged: true,
              approvalId: approval.id,
              paidPaise: settlement.appliedPaise,
              balanceDuePaise: result.totalAmount - settlement.appliedPaise,
            },
          });
          return;
        }
        if(job.settlementKind==='membership_covered'&&job.visitId)assertConnectedVisitRuntime();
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
          if(approval.priceImpact!==0)tx.create(db.collection("consultApprovedDeltas").doc(approval.id), {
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
