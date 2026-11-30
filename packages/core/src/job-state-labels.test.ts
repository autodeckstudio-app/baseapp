import { it, expect } from "vitest";
import { JOB_STATUS_LABEL, IN_STUDIO_LABEL, IN_STUDIO_STATUSES, isInStudio, jobStatusLabel } from "./job-state-labels";
it("names every job state exactly once, with no two states sharing a name", () => {
  const names = Object.values(JOB_STATUS_LABEL);
  expect(new Set(names).size).toBe(names.length);
  expect(names).not.toContain(IN_STUDIO_LABEL);
});
it("In the studio means checked in through quality check, nothing else", () => {
  expect([...IN_STUDIO_STATUSES]).toEqual(["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK"]);
  for (const s of ["PENDING_VEHICLE", "STANDBY", "READY_FOR_DELIVERY", "DELIVERED", "CANCELLED"]) expect(isInStudio(s)).toBe(false);
  expect(jobStatusLabel("UNKNOWN")).toBeUndefined();
});
