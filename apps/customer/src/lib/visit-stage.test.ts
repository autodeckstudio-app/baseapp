import { describe, expect, it } from "vitest";
import { lightReached, minutesLeft } from "./visit-stage";

describe("the light along the car", () => {
  it("only ever moves forward as the work does", () => {
    const at = ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"].map(lightReached);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(new Set(at).size).toBe(4);
  });
  it("counts minutes only when a time is set, ahead, and within two hours", () => {
    const now = Date.parse("2026-12-24T10:00:00Z");
    expect(minutesLeft("2026-12-24T11:00:00Z", now)).toBe(60);
    for (const t of [null, undefined, "2026-12-24T09:59:00Z", "2026-12-24T12:01:00Z"]) expect(minutesLeft(t, now)).toBeNull();
  });
});
