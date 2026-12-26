import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { legsFor, canMarkLeg, legPayload } from "./pickup-legs";
import { PICKUP_LEG_PROGRESS_ENABLED } from "./backend-features";
describe("pickup leg progress", () => {
  it("is enabled with the pickup-leg backend", () => expect(PICKUP_LEG_PROGRESS_ENABLED).toBe(true));
  it("lists the legs a kind has", () => {
    expect(legsFor({ kind: "both", status: "CONFIRMED" }).map((l) => l.leg)).toEqual(["pickup", "drop"]);
    expect(legsFor({ kind: "drop", status: "CONFIRMED" }).map((l) => l.leg)).toEqual(["drop"]);
  });
  it("marks only an open leg of a CONFIRMED request", () => {
    expect(canMarkLeg({ kind: "both", status: "CONFIRMED" }, "drop")).toBe(true);
    expect(canMarkLeg({ kind: "pickup", status: "CONFIRMED" }, "drop")).toBe(false);
    expect(canMarkLeg({ kind: "both", status: "CONFIRMED", dropCompletedAt: "2026-10-26T10:00:00Z" }, "drop")).toBe(false);
    for (const s of ["REQUESTED", "DONE", "DECLINED"]) expect(canMarkLeg({ kind: "both", status: s }, "pickup")).toBe(false);
  });
  it("sends the current CONFIRMED status with the leg and nothing else", () => {
    expect(legPayload("r1", "pickup")).toEqual({ requestId: "r1", status: "CONFIRMED", markLegCompleted: "pickup" });
  });
  });
