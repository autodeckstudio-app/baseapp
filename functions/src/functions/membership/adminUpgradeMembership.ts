// Admin upgrades a customer's active plan, on the customer's behalf, at the studio.
// Same price rule and same ending of the old plan as the customer's own upgrade. Studio payment only:
// cash or bank is recorded as received and the new plan is active at once; a UPI claim stays pending until
// confirmMembershipPayment, like a walk-in sale. No online payment is started.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Customer, Membership, MembershipPlan, Payment } from "@autodeck/core";
import { MEMBERSHIP_DURATION_DAYS, membershipTermDates, upgradePricePaise } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { adminUpgradeMembershipSchema } from "../../schemas/membership.js";
import { freshGrant } from "../../lib/membership-grant.js";
import { endUpgradedMembership } from "../../lib/membership-upgrade.js";
import { clubLateRule } from "../../lib/club-late-rule.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

export const adminUpgradeMembership = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(adminUpgradeMembershipSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "membership.walkin");

  const db = getFirestore();
  const membershipRef = db.collection(COLLECTIONS.memberships()).doc();
  const paymentRef = db.collection(COLLECTIONS.payments()).doc();
  const upiClaim = data.method === "upi_manual";

  const lateRule = await clubLateRule(db, user.claims.tenantId, "staff");
  return db.runTransaction(async (tx) => {
    const customerSnap = await tx.get(db.collection(COLLECTIONS.customers()).doc(data.customerId));
    if (!customerSnap.exists) throw new HttpsError("not-found", "Customer not found.");
    assertTenant(user, (customerSnap.data() as Customer).tenantId);
    const planSnap = await tx.get(db.collection(COLLECTIONS.membershipPlans()).doc(data.planId));
    if (!planSnap.exists) throw new HttpsError("not-found", "Membership plan not found.");
    const plan = planSnap.data() as MembershipPlan;
    assertTenant(user, plan.tenantId);
    if (!plan.active) throw new HttpsError("failed-precondition", "This membership plan is not currently available.");

    const liveSnap = await tx.get(
      db.collection(COLLECTIONS.memberships())
        .where("tenantId", "==", user.claims.tenantId)
        .where("customerId", "==", data.customerId)
        .where("status", "in", ["pending", "active"]),
    );
    if (liveSnap.docs.some((d) => (d.data() as Membership).status === "pending"))
      throw new HttpsError("already-exists", "A plan purchase is already pending for this customer. Confirm or cancel it first.");
    const activeDoc = liveSnap.docs.find((d) => (d.data() as Membership).status === "active");
    if (!activeDoc) throw new HttpsError("failed-precondition", "The customer needs an active plan to upgrade. Sell a membership instead.");
    const current = activeDoc.data() as Membership;
    const currentPlanSnap = await tx.get(db.collection(COLLECTIONS.membershipPlans()).doc(current.planId));
    if (!currentPlanSnap.exists) throw new HttpsError("failed-precondition", "The current plan could not be read.");
    const difference = upgradePricePaise({
      currentPlanPricePaise: (currentPlanSnap.data() as MembershipPlan).priceInPaise,
      newPlanPricePaise: plan.priceInPaise,
      washesUsed: current.washesUsed,
      pickupsUsed: current.pickupsUsed ?? 0,
    });
    if (difference === null) throw new HttpsError("failed-precondition", "Choose a plan that costs more than the current one.");

    const claimRef = db.collection(COLLECTIONS.membershipClaims()).doc(`${user.claims.tenantId}_${data.customerId}`);
    await tx.get(claimRef);

    const nowDate = new Date();
    const now = nowDate.toISOString();
    const { startDate, endDate } = membershipTermDates(nowDate, MEMBERSHIP_DURATION_DAYS);
    const membership: Membership = {
      id: membershipRef.id,
      tenantId: user.claims.tenantId,
      customerId: data.customerId,
      planId: plan.id,
      tier: plan.tier,
      status: upiClaim ? "pending" : "active",
      ...freshGrant(plan),
      ...lateRule,
      upgradeFromMembershipId: current.id,
      startDate: upiClaim ? null : startDate,
      endDate: upiClaim ? null : endDate,
      activatedAt: upiClaim ? null : now,
      activatedBy: upiClaim ? null : user.uid,
      cancelledAt: null,
      cancelledBy: null,
      cancellationReason: null,
      createdAt: now,
      updatedAt: now,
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
      amount: difference,
      currency: "INR",
      method: data.method,
      status: upiClaim ? "pending" : "completed",
      paymentUrl: null,
      razorpayPaymentLinkId: null,
      razorpayPaymentId: null,
      razorpayOrderId: null,
      razorpayRefundId: null,
      refundAmount: null,
      manualReference: upiClaim ? null : (data.manualReference ?? null),
      recordedBy: upiClaim ? null : user.uid,
      invoiceId: null,
      providerEventId: null,
      completedAt: upiClaim ? null : now,
      failedAt: null,
      cancelledAt: null,
      refundedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    tx.set(claimRef, { tenantId: user.claims.tenantId, customerId: data.customerId, membershipId: membershipRef.id, updatedAt: now });
    tx.set(membershipRef, membership);
    tx.set(paymentRef, payment);
    if (!upiClaim) endUpgradedMembership(tx, { ref: activeDoc.ref }, membershipRef.id, now);
    const meta = { onBehalfOf: data.customerId };
    writeAuditLog(tx, {
      action: "membership.upgrade_requested",
      entityType: "Membership",
      entityId: membershipRef.id,
      user,
      studioId: null,
      after: { planId: plan.id, tier: plan.tier, fromMembershipId: current.id, differencePaise: difference, paymentId: paymentRef.id, via: "admin_on_behalf", metadata: meta },
    });
    if (!upiClaim) {
      writeAuditLog(tx, { action: "payment.completed", entityType: "Payment", entityId: paymentRef.id, user, studioId: null, after: { status: "completed", targetType: "membership", membershipId: membershipRef.id, method: data.method, metadata: meta } });
      writeAuditLog(tx, { action: "membership.activated", entityType: "Membership", entityId: membershipRef.id, user, studioId: null, after: { status: "active", startDate, endDate, via: "admin_on_behalf", metadata: meta } });
    }
    return { membershipId: membershipRef.id, paymentId: paymentRef.id, amountPaise: difference, pendingClaim: upiClaim };
  });
});
