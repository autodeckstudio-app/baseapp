// Studio or garage floor: which cars a staff member sees first. Display only; every job stays reachable.
import { TEAM_BAY_TYPES, type StaffTeam } from "@autodeck/core";

/** Bay types to show, or null for the whole floor (team "both", no team saved, or "All" switched on). */
export function scopeBayTypes(team: StaffTeam | undefined | null, showAll: boolean): readonly string[] | null {
  if (showAll || !team || team === "both") return null;
  return TEAM_BAY_TYPES[team];
}

/**
 * Whether a job belongs on this person's floor. The bay decides; a car still waiting for a bay goes by
 * the service's bay type. When neither is known the job is shown, so nothing silently disappears.
 */
export function jobInScope(
  job: { bayId?: string | null; serviceId: string; bayPlan?: ReadonlyArray<{ bayId: string }> },
  types: readonly string[] | null,
  bayType: Record<string, string>,
  serviceBayType: Record<string, string>,
): boolean {
  if (!types) return true;
  // Repair and film on one visit: both teams see the car from the start, wherever it stands now.
  if (job.bayPlan?.some((p) => types.includes(bayType[p.bayId] ?? ""))) return true;
  const t = (job.bayId ? bayType[job.bayId] : undefined) ?? serviceBayType[job.serviceId];
  return t === undefined || types.includes(t);
}
