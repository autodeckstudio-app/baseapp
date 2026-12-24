import { describe, expect, it } from "vitest";
import { jobKind, jobStageIndex, jobTimeProgress } from "./job-progress.js";

const at = (h: number, m = 0) => Date.parse(`2026-12-02T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000Z`);
const iso = (h: number, m = 0) => new Date(at(h, m)).toISOString();
const job = (status: string, history: Array<[string, number]> = []) => ({ status, scheduledAt: iso(9), estimatedEndAt: iso(11), statusHistory: history.map(([s, h]) => ({ status: s, changedAt: iso(h) })) }) as never;

describe("job card header", () => {
  it("maps bay types to the three job kinds", () => {
    expect([jobKind("wash"), jobKind("protection"), jobKind("general"), jobKind(null)]).toEqual(["wash", "protection", "garage", null]);
  });
  it("places each state on the five-step bar", () => {
    expect(["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED", "PENDING_VEHICLE", "STANDBY", "CANCELLED"].map(jobStageIndex)).toEqual([0, 1, 2, 3, 4, -1, -1, -1]);
  });
  it("measures time from work start against the estimate", () => {
    expect(jobTimeProgress(job("IN_PROGRESS", [["IN_PROGRESS", 10]]), at(10, 30))).toEqual({ fraction: 0.5, overdue: false, label: "30 min left" });
    expect(jobTimeProgress(job("QUALITY_CHECK", [["IN_PROGRESS", 10]]), at(11, 15))).toEqual({ fraction: 1, overdue: true, label: "15 min over estimate" });
  });
  it("falls back to the scheduled time, and shows nothing before check-in or once the car is ready", () => {
    expect(jobTimeProgress(job("VEHICLE_RECEIVED"), at(10))?.label).toBe("1 h left");
    expect(jobTimeProgress(job("PENDING_VEHICLE"), at(10))).toBeNull();
    expect(jobTimeProgress(job("DELIVERED"), at(10))).toBeNull();
    expect(jobTimeProgress(job("READY_FOR_DELIVERY"), at(12))).toBeNull();
  });
  it("long overruns read in days", () => {
    expect(jobTimeProgress(job("VEHICLE_RECEIVED"), at(11) + (7 * 24 + 22) * 3600000)?.label).toBe("7 d 22 h over estimate");
  });
});
