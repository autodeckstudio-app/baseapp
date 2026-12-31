// Plain numbers for the Club page: members per plan and who ends this week.
import type { Membership } from "@autodeck/core";

export function membersByPlan(members: Membership[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of members) if (m.status === "active") out[m.planId] = (out[m.planId] ?? 0) + 1;
  return out;
}

/** Active members whose plan ends between today and six days from today, soonest first. */
export function endingThisWeek(members: Membership[], today: string, weekEnd: string): Membership[] {
  return members
    .filter((m) => m.status === "active" && m.endDate && m.endDate.slice(0, 10) >= today && m.endDate.slice(0, 10) <= weekEnd)
    .sort((a, b) => (a.endDate ?? "").localeCompare(b.endDate ?? ""));
}
