import { describe, expect, it } from "vitest";
import type { OperatingHours } from "@autodeck/core";
import { bookedByWindow, clock, countByWindow, sundayNote, weekLabel, windowCell } from "./week-windows";

const hours: OperatingHours[] = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d as OperatingHours["dayOfWeek"], open: "09:00", close: d === 0 ? "19:00" : "20:00", closed: d === 2 }));
const base = { today: "2026-12-17", operatingHours: hours, holidays: ["2026-12-25"] };

describe("week grid cells", () => {
  it("counts expected and arrived cars only", () => {
    expect(countByWindow([
      { window: "morning", status: "expected" },
      { window: "morning", status: "arrived" },
      { window: "morning", status: "withdrawn" },
      { window: "evening", status: "no_show" },
    ])).toEqual({ morning: 2, afternoon: 0, evening: 0 });
  });
  it("counts booked cars by their time, one per visit, and leaves out cancelled ones", () => {
    const b = (id: string, scheduledTime: string, o: object = {}) => ({ id, scheduledTime, scheduledDate: "2026-12-18", status: "CONFIRMED" as const, ...o });
    expect(bookedByWindow([
      b("a", "10:00"), b("b", "12:30", { visitId: "v" }), b("c", "12:30", { visitId: "v" }), b("d", "13:00"), b("e", "20:30"),
      b("f", "11:00", { status: "CANCELLED" }), b("g", "11:00", { scheduledDate: "2026-12-19" }),
    ], "2026-12-18")).toEqual({ morning: 2, afternoon: 1, evening: 1 });
  });
  it("shows free, cars, closed and past days", () => {
    expect(windowCell({ ...base, day: "2026-12-18", window: "morning", count: 2 })).toEqual({ text: "2 cars", tone: "busy" });
    expect(windowCell({ ...base, day: "2026-12-18", window: "morning", count: 0 })).toEqual({ text: "Free", tone: "open" });
    expect(windowCell({ ...base, day: "2026-12-18", window: "evening", count: 4 })).toEqual({ text: "4 cars", tone: "busy" });
    expect(windowCell({ ...base, day: "2026-12-22", window: "morning", count: 0 })).toEqual({ text: "Closed", tone: "closed" }); // Tuesday closed
    expect(windowCell({ ...base, day: "2026-12-25", window: "morning", count: 0 }).text).toBe("Closed"); // holiday
    expect(windowCell({ ...base, day: "2026-12-16", window: "morning", count: 1 }).tone).toBe("past");
  });
  it("keeps cars visible on a closed day", () => {
    expect(windowCell({ ...base, day: "2026-12-25", window: "morning", count: 1 }).text).toBe("1 car");
  });
  it("writes the week, the clock and the Sunday note", () => {
    expect(weekLabel("2026-12-21", "2026-12-27")).toBe("21 to 27 December");
    expect(weekLabel("2026-12-29", "2027-01-04")).toBe("29 December to 4 January");
    expect(clock("19:00")).toBe("7 pm");
    expect(clock("10:30")).toBe("10:30 am");
    expect(sundayNote(hours)).toBe(" Sunday the studio closes at 7 pm.");
    expect(sundayNote(hours.map((h) => ({ ...h, close: "20:00" })))).toBe("");
  });
});
