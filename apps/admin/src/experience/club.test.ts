import { describe, expect, it } from "vitest";
import type { Membership } from "@autodeck/core";
import { endingThisWeek, membersByPlan, shortDay } from "./club";

const m = (id: string, planId: string, status: Membership["status"], endDate: string | null) => ({ id, planId, status, endDate } as Membership);

describe("club", () => {
  const rows = [m("a", "gold", "active", "2026-12-22"), m("b", "gold", "active", "2026-12-18"), m("c", "silver", "pending", "2026-12-19"), m("d", "silver", "active", "2027-01-10"), m("e", "gold", "expired", "2026-12-20")];
  it("counts only active members per plan", () => {
    expect(membersByPlan(rows)).toEqual({ gold: 2, silver: 1 });
  });
  it("lists active members ending this week, soonest first", () => {
    expect(endingThisWeek(rows, "2026-12-17", "2026-12-23").map((r) => r.id)).toEqual(["b", "a"]);
  });
  it("writes short dates", () => {
    expect(shortDay("2026-12-22", "2026-12-17")).toBe("22 Dec");
    expect(shortDay("2027-01-05", "2026-12-17")).toBe("5 Jan 2027");
  });
});
