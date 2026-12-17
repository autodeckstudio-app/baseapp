import { describe, expect, it } from "vitest";
import { sentAt } from "./garage-quotes";

describe("garage quotes", () => {
  const now = new Date("2026-12-17T09:00:00Z");
  it("shows only the time for today", () => {
    expect(sentAt("2026-12-17T07:10:00Z", now)).toBe("12:40 pm");
  });
  it("adds the date for another day", () => {
    expect(sentAt("2026-12-14T07:10:00Z", now)).toBe("14 Dec, 12:40 pm");
  });
});
