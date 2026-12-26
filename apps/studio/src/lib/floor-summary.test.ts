import { describe, expect, it } from "vitest";
import type { ServiceJob } from "@autodeck/core";
import { pickFreeBay } from "./floor-summary";
import { railActive } from "./rail-active";

const now = Date.parse("2026-12-03T06:00:00Z");
const job = (id: string, bayId: string, status: string): ServiceJob =>
  ({ id, bayId, status, scheduledAt: "2026-12-03T05:00:00Z", estimatedEndAt: "2026-12-03T08:00:00Z", scheduledDate: "2026-12-03", estimatedEndDate: "2026-12-03", statusHistory: [] }) as unknown as ServiceJob;

describe("floor summary", () => {
      it("a walk-in keeps the bay it was opened from when free, otherwise takes the first free bay", () => {
    expect(pickFreeBay(["w1", "w2"], "w2")).toBe("w2");
    expect(pickFreeBay(["w1", "w2"], "p1")).toBe("w1");
    expect(pickFreeBay(["w1"], null)).toBe("w1");
    expect(pickFreeBay([], "w1")).toBeNull();
  });

  it("job and walk-in pages keep Bays lit in the side rail", () => {
    expect(railActive("jobs")).toBe("bays");
    expect(railActive("walkin")).toBe("bays");
    expect(railActive("alerts")).toBe("index");
    expect(railActive("memberships")).toBe("lookup");
  });
});
