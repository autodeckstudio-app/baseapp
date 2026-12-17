import { describe, expect, it } from "vitest";
import { hoursText, minutesWorked, shiftNow } from "./shifts-today";

const r = (o: Partial<{ status: "PRESENT" | "ABSENT" | "ON_LEAVE" | "HALF_DAY"; checkInAt: string | null; checkOutAt: string | null; breaks: { startedAt: string; endedAt: string | null }[] }>) => ({ status: "PRESENT" as const, checkInAt: null, checkOutAt: null, breaks: [], ...o });

describe("staff today", () => {
  it("knows who is working, on a break, gone or off", () => {
    expect(shiftNow(undefined)).toBe("not_in");
    expect(shiftNow(r({ status: "ON_LEAVE" }))).toBe("off");
    expect(shiftNow(r({ checkInAt: "2026-12-17T04:00:00Z" }))).toBe("working");
    expect(shiftNow(r({ checkInAt: "2026-12-17T04:00:00Z", breaks: [{ startedAt: "2026-12-17T07:00:00Z", endedAt: null }] }))).toBe("break");
    expect(shiftNow(r({ checkInAt: "2026-12-17T04:00:00Z", checkOutAt: "2026-12-17T12:00:00Z" }))).toBe("left");
  });
  it("counts hours less breaks", () => {
    const now = new Date("2026-12-17T08:30:00Z");
    expect(minutesWorked(r({ checkInAt: "2026-12-17T04:00:00Z", breaks: [{ startedAt: "2026-12-17T06:00:00Z", endedAt: "2026-12-17T06:30:00Z" }] }), now)).toBe(240);
    expect(hoursText(250)).toBe("4 h 10 m");
    expect(hoursText(45)).toBe("45 m");
  });
});
