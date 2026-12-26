import { membershipTermDates } from "@autodeck/core";
// Studio/admin walk-in sale: the customer is at the studio, staff have found
// (or just created) their customer record, and cash has been received.
// Cash/bank creates the membership already ACTIVE with its completed payment in one
// transaction. UPI is different: staff cannot see the AutoDeck account, so a
// UPI walk-in only CLAIMS the payment - the membership stays pending with a
// pending payment until an admin confirms it (confirmMembershipPayment).
// Creates the membership already ACTIVE with its completed payment in one
// transaction â the same state a confirmed pay-at-studio purchase ends in.
// Records who sold it and when. Refuses when the customer already has a
// pending or active membership (direct them to the pending queue instead).
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Customer, Membership, MembershipPlan, Payment } from "@autodeck/core";
import { MEMBERSHIP_DURATION_DAYS } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { createWalkinMembershipSchema } from "../../schemas/membership.js";
import { freshGrant } from "../../lib/membership-grant.js";
import { readInvite } from "../../lib/earned-gifts.js";
import { readCountedWash } from "../../lib/counted-wash.js";
import { clubLateRule } from "../../lib/club-late-rule.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

export const createWalkinMembership = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");

  const data = validate(createWalkinMembershipSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "membership.walkin");

  const db = getFirestore();
  const membershipRef = db.collection(COLLECTIONS.memberships()).doc();
  const paymentRef = db.collection(COLLECTIONS.payments()).doc();
  // Staff have no access to UPI references or the account: a UPI walk-in is a
  // claim only. Any reference the client sent is dropped, never stored.
  const upiClaim = data.method === "upi_manual";

  const lateRule = await clubLateRule(db, user.claims.tenantId, "staff");
  return db.runTransaction(async (tx) => {
    const planSnap = await tx.get(db.collection(COLLECTIONS.membershipPlans()).doc(data.planId));
    if (!planSnap.exists) throw new HttpsError("not-found", "Membership plan not found.");
    const plan = planSnap.data() as MembershipPlan;
    assertTenant(user, plan.tenantId);
    if (!plan.active) throw new HttpsError("failed-precondition", "This membership plan is not currently available.");

    const customerSnap = await tx.get(db.collection(COLLECTIONS.customers()).doc(data.customerId));
    if (!customerSnap.exists) throw new HttpsError("not-found", "Customer not found.");
    const customer = customerSnap.data() as Customer;
    assertTenant(user, customer.tenantId);

    const existingSnap = await tx.get(
      db
        .collection(COLLECTIONS.memberships())
        .where("tenantId", "==", user.claims.tenantId)
        .where("customerId", "==", data.customerId)
        .where("status", "in", ["pending", "active"])
        .limit(1),
    );
    if (!existingSnap.empty) {
      throw new HttpsError(
        "already-exists",
        "This customer already has a pending or active membership. Confirm the pending one instead of creating a duplicate.",
      );
    }

    // Same per-customer claim as purchaseMembership: serializes walkin
    // creation against concurrent purchases, upgrades and refund-restores.
    const claimRef = db.collection(COLLECTIONS.membershipClaims()).doc(`${user.claims.tenantId}_${data.customerId}`);
    const claimSnap = await tx.get(claimRef);
    if (claimSnap.exists) {
      const heldId = (claimSnap.data() as { membershipId?: string }).membershipId;
      if (heldId) {
        const heldSnap = await tx.get(db.collection(COLLECTIONS.memberships()).doc(heldId));
        const heldStatus = heldSnap.exists ? (heldSnap.data() as Membership).status : null;
        if (heldStatus === "pending" || heldStatus === "active") {
          throw new HttpsError(
            "already-exists",
            "This customer already has a pending or active membership. Confirm the pending one instead of creating a duplicate.",
          );
        }
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const { startDate, endDate } = membershipTermDates(now, MEMBERSHIP_DURATION_DAYS);

    const invitedBy = await readInvite(tx, db, { code: data.friendCode, tenantId: user.claims.tenantId, customerId: data.customerId, now });
    const counted = await readCountedWash(tx, db, { ask: data.countWash, plan, tenantId: user.claims.tenantId, customerId: data.customerId, endsWithDay: false, now });
    const membership: Membership = {
      id: membershipRef.id,
      tenantId: user.claims.tenantId,
      customerId: data.customerId,
      planId: plan.id,
      tier: plan.tier,
      status: upiClaim ? "pending" : "active",
      ...freshGrant(plan, counted?.wash),
      ...(invitedBy ? { invitedBy } : {}),
      ...lateRule,
      startDate: upiClaim ? null : startDate,
      endDate: upiClaim ? null : endDate,
      activatedAt: upiClaim ? null : nowIso,
      activatedBy: upiClaim ? null : user.uid,
      cancelledAt: null,
      cancelledBy: null,
      cancellationReason: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const payment: Payment = {
      id: paymentRef.id,
      tenantId: user.claims.tenantId,
      studioId: null,
      targetType: "membership",
      jobId: null,
      bookingId: null,
      membershipId: membershipRef.id,
      customerId: data.customerId,
      amount: counted?.toPayPaise ?? plan.priceInPaise,
      currency: "INR",
      method: data.method,
      status: upiClaim ? "pending" : "completed",
      razorpayPaymentLinkId: null,
      razorpayPaymentId: null,
      razorpayOrderId: null,
      razorpayRefundId: null,
      refundAmount: null,
      manualReference: upiClaim ? null : (data.manualReference ?? null),
      recordedBy: upiClaim ? null : user.uid,
      invoiceId: null,
      providerEventId: null,
      completedAt: upiClaim ? null : nowIso,
      failedAt: null,
      cancelledAt: null,
      refundedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tx.set(claimRef, { tenantId: user.claims.tenantId, customerId: data.customerId, membershipId: membershipRef.id, updatedAt: nowIso });
    tx.set(membershipRef, membership);
    if (counted) tx.update(counted.ref, { clubCountedOn: membershipRef.id, updatedAt: nowIso });
    tx.set(paymentRef, payment);
    writeAuditLog(tx, {
      action: "membership.purchased",
      entityType: "Membership",
      entityId: membershipRef.id,
      user,
      studioId: null,
      after: { planId: plan.id, tier: plan.tier, priceInPaise: plan.priceInPaise, paymentId: paymentRef.id, via: "walkin", ...(counted ? { countedJobId: counted.wash.jobId, countedPaise: counted.wash.paise } : {}) },
    });
    if (upiClaim) {
      writeAuditLog(tx, {
        action: "payment.initiated",
        entityType: "Payment",
        entityId: paymentRef.id,
        user,
        studioId: null,
        after: { status: "pending", targetType: "membership", membershipId: membershipRef.id, method: data.method, claim: "staff_upi" },
      });
    } else {
      writeAuditLog(tx, {
        action: "payment.completed",
        entityType: "Payment",
        entityId: paymentRef.id,
        user,
        studioId: null,
        after: { status: "completed", targetType: "membership", membershipId: membershipRef.id, method: data.method },
      });
      writeAuditLog(tx, {
        action: "membership.activated",
        entityType: "Membership",
        entityId: membershipRef.id,
        user,
        studioId: null,
        after: { status: "active", startDate, endDate, via: "walkin" },
      });
    }

    return { membershipId: membershipRef.id, paymentId: paymentRef.id, pendingClaim: upiClaim };
  });
});
