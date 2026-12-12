import { describe, it, expect } from "vitest";
import { NO_SLOT_LEFT_HOUR_IST, istSlot, scenarioAPlan } from "../qa/qa-seed-scenario-a.js";

/** An instant written as IST wall-clock, so the cases read like the CI clock. */
const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);

describe("scenario A visit timing for the browser seed", () => {
  it("books later today while a wash slot is still left", () => {
    expect(scenarioAPlan(ist("2026-12-11", "21:59"))).toEqual({ inBay: false, bookDate: "2026-12-11", bookTime: "22:00" });
    expect(scenarioAPlan(ist("2026-12-11", "09:05"))).toEqual({ inBay: false, bookDate: "2026-12-11", bookTime: "10:00" });
  });

  it(`seeds a car already in the bay from ${NO_SLOT_LEFT_HOUR_IST}:00 IST, when no slot is left today`, () => {
    expect(scenarioAPlan(ist("2026-12-11", "22:00"))).toEqual({
      inBay: true,
      bookDate: "2026-12-12",
      bookTime: "10:00",
      startAt: "2026-12-11T15:30:00.000Z",
    });
    expect(scenarioAPlan(ist("2026-12-11", "23:59")).inBay).toBe(true);
  });

  it("dates the visit today even when the run is close to midnight", () => {
    // 23:30 IST start means the car went in at 22:30 IST, still today.
    const plan = scenarioAPlan(ist("2026-12-11", "23:30"));
    if (!plan.inBay) throw new Error("expected the in-bay plan after 22:00 IST");
    expect(istSlot(new Date(plan.startAt))).toEqual({ date: "2026-12-11", time: "22:30" });
  });

  it("can be forced for a run outside those hours", () => {
    const plan = scenarioAPlan(ist("2026-12-11", "13:00"), { inBay: true });
    expect(plan.inBay).toBe(true);
    if (!plan.inBay) throw new Error("expected the forced in-bay plan");
    expect(istSlot(new Date(plan.startAt))).toEqual({ date: "2026-12-11", time: "12:00" });
  });
});
