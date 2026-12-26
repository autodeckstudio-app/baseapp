import type { CountedWash, MembershipPlan } from "@autodeck/core";

/**
 * What a new membership starts with. Always the plan's own numbers. Nothing is used yet, unless a wash paid today is its first one.
 * Owner rule (18 Oct): no washes carry forward. Unused washes end when the plan ends,
 * for a renewal and for an upgrade alike. Nothing here takes a previous plan as input on purpose.
 */
export function freshGrant(plan: Pick<MembershipPlan, "includedWashes" | "freePickups" | "prioritySlot" | "discountPercent" | "includedInteriorRefreshes" | "washServiceIds">, countedWash?: CountedWash | null) {
  return {
    washesTotal: plan.includedWashes,
    washesUsed: countedWash ? 1 : 0,
    pickupsTotal: plan.freePickups ?? 0,
    pickupsUsed: 0,
    prioritySlot: plan.prioritySlot ?? false,
    refreshesTotal: plan.includedInteriorRefreshes ?? 0,
    refreshesUsed: 0,
    discountPercent: plan.discountPercent,
    // Snapshot the plan's service binding only when the plan has one, so
    // purchases under legacy plans keep the legacy global-flag behavior.
    ...(plan.washServiceIds !== undefined
      ? { washServiceIds: [...plan.washServiceIds] }
      : {}),
    ...(countedWash ? { countedWash } : {}),
  };
}
