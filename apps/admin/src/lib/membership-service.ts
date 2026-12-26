"use client";

import { httpsCallable } from "firebase/functions";
import { collection, doc, getDoc, getDocs, onSnapshot, query, where, type Unsubscribe } from "firebase/firestore";
import { getEffectiveMembershipStatus } from "@autodeck/core";
import type { Customer, Membership, MembershipPlan, MembershipRefreshUsage, MembershipTier, Payment, ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { db, functions } from "./firebase";

export async function getMembershipPlans(): Promise<MembershipPlan[]> {
  const fn = httpsCallable<Record<string, never>, { plans: MembershipPlan[] }>(
    functions,
    "getMembershipPlans",
  );
  const result = await fn({});
  return result.data.plans;
}

export interface CreateMembershipPlanInput {
  tier: MembershipTier;
  name: string;
  priceInPaise: number;
  includedWashes: number;
  discountPercent: number;
  freePickups?: number;
  prioritySlot?: boolean;
  includedInteriorRefreshes?: number;
}

export async function createMembershipPlan(input: CreateMembershipPlanInput): Promise<MembershipPlan> {
  const fn = httpsCallable<CreateMembershipPlanInput, { plan: MembershipPlan }>(
    functions,
    "createMembershipPlan",
  );
  const result = await fn(input);
  return result.data.plan;
}

export type UpdateMembershipPlanInput = Partial<Omit<CreateMembershipPlanInput, "tier">> & {
  planId: string;
};

export async function updateMembershipPlan(input: UpdateMembershipPlanInput): Promise<void> {
  const fn = httpsCallable(functions, "updateMembershipPlan");
  await fn(input);
}

export async function setMembershipPlanActive(planId: string, active: boolean): Promise<void> {
  const fn = httpsCallable(functions, "setMembershipPlanActive");
  await fn({ planId, active });
}

export async function activateMembership(membershipId: string): Promise<void> {
  const fn = httpsCallable(functions, "activateMembership");
  await fn({ membershipId });
}

export async function cancelMembership(membershipId: string, reason: string): Promise<void> {
  const fn = httpsCallable(functions, "cancelMembership");
  await fn({ membershipId, reason });
}

// Staff readout for the Platinum interior refresh benefit: wash/discount usage
// plus the separate refresh records (kept out of the money-path usage rows).
export async function getMembershipUsage(membershipId: string): Promise<{ usage: unknown[]; refreshUsage: MembershipRefreshUsage[] }> {
  const fn = httpsCallable<{ membershipId: string }, { usage: unknown[]; refreshUsage: MembershipRefreshUsage[] }>(
    functions,
    "getMembershipUsage",
  );
  const result = await fn({ membershipId });
  return result.data;
}

/** The Office gives one Club wash back. `washesUsed` is the number on screen, so a second tap changes nothing. */
export const giveWashBack = async (membershipId: string, washesUsed: number) =>
  (await httpsCallable<{ what: "wash"; membershipId: string; washesUsed: number }, { washesUsed: number }>(functions, "giveBack")({ what: "wash", membershipId, washesUsed })).data;

// Admin-only correction: return one recorded interior refresh credit.
export async function restoreMembershipRefresh(input: {
  membershipId: string;
  refreshUsageId: string;
}): Promise<{ alreadyRestored: boolean; refreshesUsed: number }> {
  const fn = httpsCallable<typeof input, { alreadyRestored: boolean; refreshesUsed: number }>(
    functions,
    "restoreMembershipRefresh",
  );
  const result = await fn(input);
  return result.data;
}

// ---- Pending payment queue + walk-in sales (FIX8) ----

export interface PendingMembershipRow {
  membership: Membership;
  payment: Payment | null;
  customerName: string;
  customerPhone: string;
  planName: string;
}

/** Pending (unpaid) membership purchase requests for the tenant, newest first. */
export async function listPendingMemberships(tenantId: string): Promise<PendingMembershipRow[]> {
  const snap = await getDocs(
    query(collection(db, COLLECTIONS.memberships()), where("tenantId", "==", tenantId), where("status", "==", "pending")),
  );
  const rows: PendingMembershipRow[] = [];
  for (const d of snap.docs) {
    const membership = d.data() as Membership;
    const [paySnap, custSnap, planSnap] = await Promise.all([
      getDocs(query(collection(db, COLLECTIONS.payments()), where("tenantId", "==", tenantId), where("membershipId", "==", membership.id))),
      getDoc(doc(db, COLLECTIONS.customers(), membership.customerId)),
      getDoc(doc(db, COLLECTIONS.membershipPlans(), membership.planId)),
    ]);
    const payment = paySnap.docs.map((p) => p.data() as Payment).find((p) => p.status === "pending" || p.status === "processing") ?? paySnap.docs[0]?.data() as Payment | null ?? null;
    const customer = custSnap.exists() ? (custSnap.data() as Customer) : null;
    const plan = planSnap.exists() ? (planSnap.data() as MembershipPlan) : null;
    rows.push({
      membership,
      payment,
      customerName: customer?.name ?? "Unknown customer",
      customerPhone: customer?.phone ?? "",
      planName: plan?.name ?? membership.tier,
    });
  }
  return rows.sort((a, b) => b.membership.createdAt.localeCompare(a.membership.createdAt));
}

export async function confirmMembershipPayment(input: { membershipId: string; method: "cash" | "upi_manual" | "bank_transfer"; manualReference?: string | undefined }): Promise<void> {
  const fn = httpsCallable(functions, "confirmMembershipPayment");
  await fn(input);
}

export async function createWalkinMembership(input: { customerId: string; planId: string; method: "cash" | "upi_manual" | "bank_transfer"; manualReference?: string | undefined; countWash?: { jobId: string; toPayPaise: number } | null; friendCode?: string | null }): Promise<{ membershipId: string; paymentId: string }> {
  const fn = httpsCallable<typeof input, { membershipId: string; paymentId: string }>(functions, "createWalkinMembership");
  const result = await fn(input);
  return result.data;
}

export async function adminUpgradeMembership(input: { customerId: string; planId: string; method: "cash" | "upi_manual" | "bank_transfer"; manualReference?: string | undefined }): Promise<{ membershipId: string; paymentId: string; amountPaise: number; pendingClaim: boolean }> {
  const fn = httpsCallable<typeof input, { membershipId: string; paymentId: string; amountPaise: number; pendingClaim: boolean }>(functions, "adminUpgradeMembership");
  return (await fn(input)).data;
}

export async function adminSellGift(input: { customerId: string; method: "cash" | "bank_transfer"; manualReference?: string | undefined }): Promise<{ giftId: string; amountPaise: number; code: string }> {
  const fn = httpsCallable<typeof input, { giftId: string; amountPaise: number; code: string }>(functions, "adminSellGift");
  return (await fn(input)).data;
}

/** Their visits, to see whether a wash paid today counts towards a plan. */
export async function visitsOf(tenantId: string, customerId: string): Promise<ServiceJob[]> {
  return (await getDocs(query(collection(db, COLLECTIONS.jobs()), where("tenantId", "==", tenantId), where("customerId", "==", customerId)))).docs.map((d) => d.data() as ServiceJob);
}

/** Normalize an Indian mobile entry to the stored "+91..." form. */
export function normalizePhone(input: string): string {
  const digits = input.replace(/[^0-9]/g, "");
  return `+91${digits.slice(-10)}`;
}

export async function findCustomerByPhone(tenantId: string, phone: string): Promise<Customer | null> {
  const snap = await getDocs(
    query(collection(db, COLLECTIONS.customers()), where("tenantId", "==", tenantId), where("phone", "==", phone)),
  );
  const d = snap.docs[0];
  return d && !(d.data() as Customer).deletedAt ? (d.data() as Customer) : null;
}

export async function createWalkinCustomer(input: { name: string; email: string; phone?: string }): Promise<{ customer: Customer; created: boolean }> {
  const fn = httpsCallable<typeof input, { customer: Customer; created: boolean }>(functions, "createWalkinCustomer");
  const result = await fn(input);
  return result.data;
}

/** Live tenant-wide membership feed (admin role). Stored status is corrected for expiry on read. */
export function listenToTenantMemberships(tenantId: string, onData: (m: Membership[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, COLLECTIONS.memberships()), where("tenantId", "==", tenantId)),
    (snap) => onData(snap.docs.map((d) => { const m = d.data() as Membership; return { ...m, status: getEffectiveMembershipStatus(m) }; })),
    onError,
  );
}
