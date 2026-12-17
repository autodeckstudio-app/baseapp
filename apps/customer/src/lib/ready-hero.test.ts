import { describe, expect, it } from "vitest";
import { readyHero } from "./ready-hero";

describe("ready hero", () => {
  it("names the car, the ready time and the weekday close", () => {
    const wed = Date.parse("2026-12-16T12:00:00Z");
    expect(readyHero({ model: "Creta", readyAt: "2026-12-16T11:42:00Z", now: wed })).toEqual({ pill: "Ready since 5:12 pm", title: "Your Creta is ready", line: "Collect by 9 pm · AutoDeck Studio" });
  });
  it("closes at 7 pm on Sunday and copes with no model or time", () => {
    const sun = Date.parse("2026-12-20T08:00:00Z");
    expect(readyHero({ model: null, readyAt: null, now: sun })).toEqual({ pill: null, title: "Your car is ready", line: "Collect by 7 pm · AutoDeck Studio" });
  });
});
