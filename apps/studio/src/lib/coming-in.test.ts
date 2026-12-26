import { describe, expect, it } from "vitest";
import type { Booking, ServiceJob, VisitRequestRead } from "@autodeck/core";
import { arrivalTime, arrivals, dayChips, dayRest, restLine } from "./coming-in";

const day = "2026-12-24";
const job = (id: string, status: string, at = "2026-12-24T05:30:00Z") => ({ id, status, scheduledAt: at }) as ServiceJob;
const visit = (id: string, window: string, status = "expected") => ({ id, window, status }) as VisitRequestRead;

describe("Coming in", () => {
  it("puts every kind of booking in one list, earliest first", () => {
    const list = arrivals(day, [job("j", "PENDING_VEHICLE"), job("here", "IN_PROGRESS")], [visit("pm", "afternoon"), visit("am", "morning"), visit("gone", "morning", "arrived")], [{ id: "b", scheduledAt: "2026-12-24T11:00:00Z" } as Booking]);
    expect(list.map((a) => a.id)).toEqual(["am", "j", "pm", "b"]);
    expect(list.map((a) => arrivalTime(a, day))).toEqual(["Morning", "11:00", "Afternoon", "4:30"]);
  });
  it("a car booked for tomorrow that comes this evening is listed today, and is here once it is with us", () => {
    const early = { ...job("early", "PENDING_VEHICLE"), scheduledDate: "2099-01-02", dropOffDay: day } as ServiceJob;
    const list = arrivals(day, [early], [], []);
    expect(list.map((a) => arrivalTime(a, day))).toEqual(["This evening"]);
    const here = { ...early, droppedOffAt: "x" } as ServiceJob;
    expect(arrivals(day, [here], [], [])).toEqual([]); expect(dayRest([here], []).here).toHaveLength(1);
  });
  it("a car that is here with nothing saved leads the list until its work is saved", () => {
    const came = (started: boolean) => ({ ...visit("came", "evening", "arrived"), started }) as VisitRequestRead;
    const list = arrivals(day, [], [visit("am", "morning"), came(false)], []);
    expect(list.map((a) => [a.id, arrivalTime(a, day)])).toEqual([["came", "Continue"], ["am", "Morning"]]);
    expect(arrivals(day, [], [came(true)], [])).toEqual([]);
    expect(dayRest([], [came(false)]).came).toEqual([]); expect(dayRest([], [came(true)]).came).toHaveLength(1);
  });
  it("says what else belongs to the day, so finished and cancelled cars stay findable", () => {
    const rest = dayRest([job("a", "IN_PROGRESS"), job("b", "DELIVERED"), job("c", "DELIVERED"), job("d", "CANCELLED"), job("e", "PENDING_VEHICLE")], [visit("v", "morning", "no_show")]);
    expect(restLine(rest)).toBe("1 here, 2 done, 2 cancelled");
    expect(restLine(dayRest([], []))).toBe("");
  });
  it("names the days the way people say them", () => {
    expect(dayChips(day, 4).map((d) => d.label)).toEqual(["Today", "Tomorrow", "Saturday", "Sunday"]);
    expect(dayChips("2026-12-31", 2)[1]!.id).toBe("2027-01-01");
  });
});
