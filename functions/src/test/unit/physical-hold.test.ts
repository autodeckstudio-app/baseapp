import { describe, expect, it } from "vitest";
import { addPhysicalHolds, physicalHoldInterval } from "../../lib/bay-type-lock.js";
import type { OccupiedInterval } from "../../lib/availability.js";

describe("physical bay hold", () => {
  const now = new Date("2026-11-30T09:30:00.000Z"); // 15:00 in Ahmedabad

  it("blocks the bay from now until the start of tomorrow in the studio's timezone", () => {
    const hold = physicalHoldInterval(now, "Asia/Kolkata");
    expect(hold.startAt.toISOString()).toBe("2026-11-30T09:30:00.000Z");
    expect(hold.endAt.toISOString()).toBe("2026-11-30T18:30:00.000Z"); // 00:00 on 1 Dec, IST
  });

  it("adds the hold only to held bays and keeps their planned intervals", () => {
    const planned: OccupiedInterval = { startAt: new Date("2026-12-02T04:30:00.000Z"), endAt: new Date("2026-12-02T08:30:00.000Z") };
    const occupied = new Map<string, OccupiedInterval[]>([["ppf-1", [planned]], ["wash-1", []]]);
    addPhysicalHolds(occupied, new Set(["ppf-1"]), now, "Asia/Kolkata");
    expect(occupied.get("ppf-1")).toHaveLength(2);
    expect(occupied.get("ppf-1")?.[0]).toBe(planned);
    expect(occupied.get("wash-1")).toEqual([]);
  });

  it("leaves a later day free: the hold ends before tomorrow opens", () => {
    const hold = physicalHoldInterval(now, "Asia/Kolkata");
    const tomorrowTen = new Date("2026-12-01T04:30:00.000Z"); // 10:00 IST
    expect(hold.endAt.getTime()).toBeLessThanOrEqual(tomorrowTen.getTime());
  });
});
