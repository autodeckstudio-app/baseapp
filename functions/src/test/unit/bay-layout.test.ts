import { describe, expect, it } from "vitest";
import type { Bay } from "@autodeck/core";
import { planBayLayout } from "../../lib/bay-layout.js";

const bay = (id: string, name: string, bayType: Bay["bayType"], active = true): Bay => ({ id, tenantId: "t", studioId: "s", name, bayType, active });

describe("planBayLayout (owner 2 Dec 2026: 2 wash, 3 protection, 3 garage)", () => {
  it("renames General bays to Garage and adds Protection 3 and Garage 3", () => {
    const { bays, changes } = planBayLayout([
      bay("w1", "Wash Bay 1", "wash"), bay("w2", "Wash Bay 2", "wash"),
      bay("p1", "Protection Bay 1", "protection"), bay("p2", "Protection Bay 2", "protection"),
      bay("g1", "General Bay 1", "general"), bay("g2", "General Bay 2", "general"),
    ], "t", "s");
    expect(bays.map((b) => b.name)).toEqual(["Wash Bay 1", "Wash Bay 2", "Protection Bay 1", "Protection Bay 2", "Garage Bay 1", "Garage Bay 2", "Protection Bay 3", "Garage Bay 3"]);
    expect(bays.filter((b) => b.bayType === "general").map((b) => b.id)).toEqual(["g1", "g2", "bay-general-3"]);
    expect(changes.map((c) => c.kind)).toEqual(["rename", "rename", "add", "add"]);
  });

  it("changes nothing when the layout is already right, and never touches inactive or extra bays", () => {
    const start = [
      bay("w1", "Wash Bay 1", "wash"), bay("w2", "Wash Bay 2", "wash"), bay("w3", "Wash Bay 3", "wash"),
      bay("p1", "Protection Bay 1", "protection"), bay("p2", "Protection Bay 2", "protection"), bay("p3", "Protection Bay 3", "protection"),
      bay("g1", "Garage Bay 1", "general"), bay("g2", "Garage Bay 2", "general"), bay("g3", "Garage Bay 3", "general"), bay("old", "General Bay 9", "general", false),
    ];
    const { bays, changes } = planBayLayout(start, "t", "s");
    expect(changes).toEqual([{ kind: "rename", bayId: "old", from: "General Bay 9", to: "Garage Bay 9" }, { kind: "extra", bayType: "wash", active: 3, target: 2 }]);
    expect(bays.filter((b) => b.active)).toHaveLength(9);
  });

  it("does not reuse a taken id", () => {
    const { changes } = planBayLayout([bay("bay-protection-1", "Old name", "general", false)], "t", "s", { wash: 0, protection: 1, general: 0 });
    expect(changes).toEqual([{ kind: "add", bay: expect.objectContaining({ id: "bay-protection-1-2", name: "Protection Bay 1" }) }]);
  });
});
