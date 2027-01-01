import { afterEach, expect, it, vi } from "vitest";
import { Pace, needsStill, rememberStill } from "./world-pace";

const run = (pace: Pace, gap: number, times: number) => { const said: string[] = []; for (let i = 0; i < times; i++) { const a = pace.took(gap); said.push(a); if (a === "stop") break; } return said; };
afterEach(() => vi.unstubAllGlobals());

it("a phone that keeps up is left alone, also in battery saver", () => {
  expect(new Set(run(new Pace(), 16, 600))).toEqual(new Set(["fine"]));
  const saver = new Pace(); expect(run(saver, 33, 900)).not.toContain("stop"); expect(saver.sharpness).toBe(0.75);
});
it("a slow phone first gets a softer picture, then the still one", () => {
  const said = run(new Pace(), 70, 900);
  expect(said).toContain("softer"); expect(said.at(-1)).toBe("stop");
});
it("a phone that stands still for the view is freed within a few pictures, however slow they are", () => {
  for (const gap of [150, 400, 1500]) expect(run(new Pace(), gap, 50).length).toBeLessThanOrEqual(12);
});
it("one long wait while a page loads, or coming back to the app, does not end the view", () => {
  const pace = new Pace(); run(pace, 16, 60);
  expect([300, 16, 16, 400, 16, 60_000, 16].map((g) => pace.took(g))).not.toContain("stop");
});
it("remembers a slow phone for a week, and works without storage", () => {
  const kept = new Map<string, string>(); vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  const day = 24 * 3600_000, now = 1_800_000_000_000;
  expect(needsStill(now)).toBe(false); rememberStill(now);
  expect([needsStill(now + day), needsStill(now + 8 * day)]).toEqual([true, false]);
  vi.stubGlobal("localStorage", undefined); rememberStill(now); expect(needsStill(now)).toBe(false);
});
