import type { Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import type { AuthorizedUser } from "@autodeck/auth";
import type { Membership, MembershipPlan, Payment } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { assertTenant } from "../middleware/auth.js";
import { requireCustomerDocId } from "./customer-identity.js";
import { assertMembershipIdentityCompatible } from "./membership-identity-compat.js";
import { freshGrant } from "./membership-grant.js";
import { obtainMembershipPaymentLink } from "./membership-payment-link.js";
import { membershipPaymentUrl } from "./membership-payment-url.js";
import { getPaymentProvider } from "./razorpay-provider.js";

/** What buying a plan and moving up to a dearer plan both do: who is asking, which plan, and the two records they create. */

/** The customer's own record and the plan they chose, refused unless the plan is on sale at their studio. */
export async function customerAndPlan(db: Firestore, user: AuthorizedUser, planId: string): Promise<{ customerId: string; plan: MembershipPlan }> {
  const customerId = await requireCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  await assertMembershipIdentityCompatible(db, user.claims.tenantId, user.uid, customerId);
  const planSnap = await db.collection(COLLECTIONS.membershipPlans()).doc(planId).get();
  if (!planSnap.exists) throw new HttpsError("not-found", "Membership plan not found.");
  const plan = planSnap.data() as MembershipPlan;
  assertTenant(user, plan.tenantId);
  if (!plan.active) throw new HttpsError("failed-precondition", "This membership plan is not currently available.");
  return { customerId, plan };
}

/** A plan that waits for its payment, and that payment. Nothing is active until the money is confirmed. */
export function pendingMembership(input: {
  membershipId: string;
  paymentId: string;
  tenantId: string;
  customerId: string;
  plan: MembershipPlan;
  lateRule: { creditsForgiven?: number };
  method: Payment["method"];
  amount: number;
  now: string;
  upgradeFromMembershipId?: string;
}): { membership: Membership; payment: Payment } {
  const { membershipId, paymentId, tenantId, customerId, plan, now } = input;
  return {
    membership: {
      id: membershipId,
      tenantId,
      customerId,
      planId: plan.id,
      tier: plan.tier,
      status: "pending",
      ...freshGrant(plan),
      ...input.lateRule,
      ...(input.upgradeFromMembershipId ? { upgradeFromMembershipId: input.upgradeFromMembershipId } : {}),
      startDate: null,
      endDate: null,
      activatedAt: null,
      activatedBy: null,
      cancelledAt: null,
      cancelledBy: null,
      cancellationReason: null,
      createdAt: now,
      updatedAt: now,
    },
    payment: {
      id: paymentId,
      tenantId,
      studioId: null,
      targetType: "membership",
      jobId: null,
      bookingId: null,
      membershipId,
      customerId,
      amount: input.amount,
      currency: "INR",
      method: input.method,
      status: "pending",
      paymentUrl: null,
      razorpayPaymentLinkId: null,
      razorpayPaymentId: null,
      razorpayOrderId: null,
      razorpayRefundId: null,
      refundAmount: null,
      manualReference: null,
      recordedBy: null,
      invoiceId: null,
      providerEventId: null,
      completedAt: null,
      failedAt: null,
      cancelledAt: null,
      refundedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  };
}

type Answer = { membershipId: string; paymentId: string | null; paymentUrl: string | null };

/** The same request sent twice gets the plan and payment it already made, never a second one. */
export async function sameRequestAgain(db: Firestore, user: AuthorizedUser, membershipId: string): Promise<Answer> {
  const paymentSnap = await db
    .collection(COLLECTIONS.payments())
    .where("membershipId", "==", membershipId)
    .where("status", "in", ["pending", "processing", "completed"])
    .limit(1)
    .get();
  const payment = paymentSnap.docs[0]?.data() as Payment | undefined;
  return { membershipId, paymentId: payment?.id ?? null, paymentUrl: await membershipPaymentUrl(db, payment, user.phone ?? "") };
}

/** Once the two records are saved: the payment page for an online payment, nothing more for paying at the studio. */
export async function howToPay(db: Firestore, user: AuthorizedUser, membershipId: string, paymentId: string, method: Payment["method"]): Promise<Answer> {
  if (method !== "razorpay_payment_link") return { membershipId, paymentId, paymentUrl: null };
  const stored = (await db.collection(COLLECTIONS.payments()).doc(paymentId).get()).data() as Payment;
  const link = await obtainMembershipPaymentLink(db, stored, getPaymentProvider(), user.phone ?? "");
  return { membershipId, paymentId, paymentUrl: link.outcome === "link_ready" ? link.paymentUrl : null };
}
