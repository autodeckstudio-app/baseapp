// What each person does (owner, 25 Dec 2026). Sign-in stays one kind of account; this decides which cars someone sees
// first, whose name fits a car, and who writes prices. Nothing here hides a car: "All" always shows the whole floor.
import { TEAM_BAY_TYPES, type StaffTeam } from "./types/studio.js";

export type StaffWork = "washer" | "detailer" | "garage_manager" | "garage_helper";
export const STAFF_WORK: readonly StaffWork[] = ["washer", "detailer", "garage_manager", "garage_helper"];
export const STAFF_WORK_LABEL: Record<StaffWork, string> = { washer: "Washer", detailer: "Detailer", garage_manager: "Garage manager", garage_helper: "Garage helper" };
export const workTeam = (work: StaffWork | null): StaffTeam => (!work ? "both" : work === "washer" || work === "detailer" ? "studio" : "garage");

type Person = { work?: StaffWork | null | undefined; team?: StaffTeam | null | undefined };
/** Bay types this person works in, or null for the whole floor. A detailer washes too; a washer only washes. */
export function workBayTypes(p: Person): readonly string[] | null {
  if (p.work === "washer") return ["wash"];
  const team = p.work ? workTeam(p.work) : p.team;
  return !team || team === "both" ? null : TEAM_BAY_TYPES[team];
}
/** Prices are written by the garage manager and by detailers, not by washers and helpers. */
export const writesPrices = (p: Person): boolean => p.work !== "washer" && p.work !== "garage_helper";
/** A helper takes free cars. Moving a car between people in the garage is the manager's call. */
export const movesCars = (p: Person): boolean => p.work !== "garage_helper";
/** "Garage helper", or the team when the office has not said what they do. */
export const workWord = (p: Person): string => (p.work ? STAFF_WORK_LABEL[p.work] : p.team === "studio" ? "Studio team" : p.team === "garage" ? "Garage team" : "All work");
