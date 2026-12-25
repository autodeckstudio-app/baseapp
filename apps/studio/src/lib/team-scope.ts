// Studio or garage floor: which cars a staff member sees first. Display only; every job stays reachable.
import { workBayTypes, type StaffTeam, type StaffWork } from "@autodeck/core";

export interface FloorPart { work?: StaffWork | null | undefined; team?: StaffTeam | null | undefined }
/** Bay types to show, or null for the whole floor (all work, nothing saved, or "All" switched on). */
export const scopeBayTypes = (me: FloorPart, showAll: boolean): readonly string[] | null => (showAll ? null : workBayTypes(me));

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
