import { describe, expect, it } from "vitest";
import type { ServiceJob } from "@autodeck/core";
import { bayLoadByKind, pickFreeBay, stagePipeline } from "./floor-summary";
import { railActive } from "./rail-active";

const now = Date.parse("2026-12-03T06:00:00Z");
const job = (id: string, bayId: string, status: string): ServiceJob =>
  ({ id, bayId, status, scheduledAt: "2026-12-03T05:00:00Z", estimatedEndAt: "2026-12-03T08:00:00Z", scheduledDate: "2026-12-03", estimatedEndDate: "2026-12-03", statusHistory: [] }) as unknown as ServiceJob;

describe("floor summary", () => {
  it("counts each car once, in its own stage", () => {
    const p = stagePipeline([job("a", "w1", "IN_PROGRESS"), job("b", "w2", "IN_PROGRESS"), job("c", "p1", "READY_FOR_DELIVERY"), job("d", "g1", "DELIVERED")]);
    expect(p.map((s) => `${s.label}:${s.count}`)).toEqual(["Due:0", "Arrived:0", "Work:2", "QC:0", "Ready:1"]);
  });

  it("shows bay load for the owner's 2 wash, 3 protection and 3 garage bays, skipping inactive bays", () => {
    const bays = [
      { id: "w1", bayType: "wash", active: true }, { id: "w2", bayType: "wash", active: true },
      { id: "p1", bayType: "protection", active: true }, { id: "p2", bayType: "protection", active: true }, { id: "p3", bayType: "protection", active: true },
      { id: "g1", bayType: "general", active: true }, { id: "g2", bayType: "general", active: true }, { id: "g3", bayType: "general", active: true },
      { id: "old", bayType: "general", active: false },
    ];
    const load = bayLoadByKind(bays, [job("a", "w1", "IN_PROGRESS"), job("b", "p2", "QUALITY_CHECK"), job("c", "g1", "DELIVERED")], now);
    expect(load).toEqual([
      { kind: "wash", label: "Wash", used: 1, total: 2 },
      { kind: "protection", label: "Protection", used: 1, total: 3 },
      { kind: "garage", label: "Garage", used: 0, total: 3 },
    ]);
  });

  it("a walk-in keeps the bay it was opened from when free, otherwise takes the first free bay", () => {
    expect(pickFreeBay(["w1", "w2"], "w2")).toBe("w2");
    expect(pickFreeBay(["w1", "w2"], "p1")).toBe("w1");
    expect(pickFreeBay(["w1"], null)).toBe("w1");
    expect(pickFreeBay([], "w1")).toBeNull();
  });

  it("job and walk-in pages keep Bays lit in the side rail", () => {
    expect(railActive("jobs")).toBe("bays");
    expect(railActive("walkin")).toBe("walkin");
    expect(railActive("visit-requests")).toBe("expected");
    expect(railActive("calendar")).toBe("bays");
    expect(railActive("memberships")).toBe("lookup");
  });
});
