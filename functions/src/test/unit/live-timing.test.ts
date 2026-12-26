import { describe, expect, it } from "vitest";
import type { StudioConfig } from "@autodeck/core";
import { assertNotice } from "../../lib/booking-notice.js";
import { localToUTC, readyFrom, utcToLocalDate, utcToLocalTime } from "../../lib/schedule.js";

const IST = "Asia/Kolkata", DAY = "2026-08-17"; // Monday
const config = { timezone: IST, holidays: [], operatingHours: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, open: "10:00", close: "21:00", closed: false })) } as unknown as StudioConfig;
const ready = (from: string, minutes: number, kinds: (string | undefined)[]) => { const end = readyFrom(localToUTC(DAY, from, IST), minutes, config, kinds); return `${utcToLocalDate(end, IST) === DAY ? "tonight" : "next day"} ${utcToLocalTime(end, IST)}`; };

describe("when work that starts now is ready", () => {
  it("a late wash is finished the same night, up to an hour after closing", () => {
    expect(ready("20:50", 45, ["washing"])).toBe("tonight 21:35");
    expect(ready("20:50", 90, ["washing"])).toBe("next day 11:20");
  });
  it("bigger work, a visit that includes it, and work of an unknown kind carry on in the morning", () => {
    expect(ready("20:30", 60, ["ceramic"])).toBe("next day 10:30");
    expect(ready("20:30", 60, ["washing", "ppf"])).toBe("next day 10:30");
    expect(ready("20:30", 60, [undefined])).toBe("next day 10:30");
  });
  it("work that fits the day is not changed", () => expect(ready("11:00", 60, ["washing"])).toBe("tonight 12:00"));
});

describe("notice before a start", () => {
  const now = localToUTC(DAY, "12:00", IST);
  const book = (time: string, kinds: string[], isCustomer = true) => () => assertNotice({ isCustomer, start: localToUTC(DAY, time, IST), kinds, config, now });
  it("asks a customer for 30 minutes for a wash and 3 hours for bigger work, with a little grace", () => {
    expect(book("12:30", ["washing"])).not.toThrow();
    expect(book("12:20", ["washing"])).not.toThrow();
    expect(book("12:10", ["washing"])).toThrow("too close");
    expect(book("15:00", ["ppf"])).not.toThrow();
    expect(book("14:00", ["washing", "ppf"])).toThrow("too close");
  });
  it("never holds back the team or the office", () => expect(book("12:01", ["ppf"], false)).not.toThrow());
});
