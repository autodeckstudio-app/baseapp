import React from "react";
import { act, create } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { ClubPlans, PlanHolds, monthLine } from "./ClubPlans";
import type { CompareCol } from "../lib/membership-view";

const col = (over: Partial<CompareCol>): CompareCol => ({ id: "a", name: "Existing plan", price: 123400, washes: 3, perWash: 41133, pickups: 0, priority: false, discount: 0, current: false, best: false, ...over }) as CompareCol;
const text = async (el: React.ReactElement) => { let r: any; await act(async () => { r = create(el); }); const t = JSON.stringify(r.toJSON()); return { r, t }; };

it("a plate shows the plan's own name, washes and price, and picking it returns its id", async () => {
  const pick = vi.fn();
  const { r, t } = await text(<ClubPlans cols={[col({})]} picked={null} onPick={pick} />);
  for (const x of ["Existing plan", "3 washes", "1,234 for 30 days"]) expect(t).toContain(x);
  expect(t).not.toMatch(/SAVE|Most chosen|Best rate|Your plan/);
  await act(async () => r.root.findAll((n: any) => typeof n.props.onPress === "function")[0].props.onPress());
  expect(pick).toHaveBeenCalledWith("a");
  await act(async () => r.unmount());
});
it("lists only what the plan holds", async () => {
  const none = await text(<PlanHolds plan={col({})} />);
  expect(none.t).not.toMatch(/pickup|refresh|First pick|off other/);
  const full = await text(<PlanHolds plan={col({ pickups: 2, priority: true, discount: 12 })} />);
  for (const x of ["2 free pickups", "First pick of times", "12% off other services"]) expect(full.t).toContain(x);
});
it("says about only when the rate is rounded, and the starter plan makes no value claim", () => {
  expect(monthLine(col({}))).toContain("about ");
  expect(monthLine(col({ perWash: 40000 }))).not.toContain("about");
  expect(monthLine(col({ name: "Starter", perWash: 45000 }))).toBe("30 days");
});
