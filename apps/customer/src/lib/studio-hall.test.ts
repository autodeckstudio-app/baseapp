import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { cameraAt, lightsAt, signalHall } from "./studio-hall";

/** Where a point lands on the screen, -1 to 1 both ways. */
const land = (m: Float32Array, x: number, y: number, z: number) => {
  const at = (r: number) => m[r]! * x + m[r + 4]! * y + m[r + 8]! * z + m[r + 12]!;
  return [at(0) / at(3), at(1) / at(3)] as const;
};
describe("the live studio behind the sign-in", () => {
  it("lights come on from the back to the front, then the headlights, and stay on", () => {
    expect(lightsAt(0, Infinity)).toEqual([0, 0, 0, 0, 0]);
    const [shelves, back, middle, front, head] = lightsAt(0.7, Infinity) as [number, number, number, number, number];
    expect(shelves).toBeGreaterThan(0.5); expect(back).toBeGreaterThan(0); expect([middle, front, head]).toEqual([0, 0, 0]);
    for (const l of lightsAt(6, Infinity)) expect(l).toBeCloseTo(1, 5);
  });
  it("the Google button flashes the headlights twice and touches no other light", () => {
    const head = (s: number) => lightsAt(6, s)[4]!;
    expect([head(0.1), head(0.25), head(0.4), head(0.6)].map((l) => l > 1)).toEqual([true, false, true, false]);
    expect(head(1.2)).toBeCloseTo(1, 5); expect(lightsAt(6, 0.1).slice(0, 4)).toEqual(lightsAt(6, 9).slice(0, 4));
  });
  it("the whole car stays in the frame on every phone, however far a finger moves the camera", () => {
    // Nose and tail of the car, metres from the filming camera, on the tall picture.
    const half = 18 / 52, z = 6.7, ends = [0.1697, 0.84646].map((u) => (u - 0.5) * 2 * half * z);
    for (const ratio of [640 / 360, 800 / 360, 844 / 390, 932 / 430]) for (const x of [-0.55, 0, 0.55]) for (const near of [0.1, -0.85]) {
      const m = cameraAt("tall", ratio, x, 0.12, near);
      for (const e of ends) expect(Math.abs(land(m, e, 0, -z)[0])).toBeLessThan(1);
    }
  });
  it("a tap before the scene is ready does nothing and never throws", () => { expect(() => { signalHall("flash"); signalHall("rest"); }).not.toThrow(); });
  it("each screen shape has all its pictures and stays light for a phone on 4G", () => {
    for (const v of ["tall", "wide"]) {
      const files = ["w.webp", "c3.webp", "c2.webp", "c1.webp", "h.webp", "car.webp", "room.png", "far.png"].map((f) => resolve("public/sign-in", `${v}-${f}`));
      for (const f of [...files, resolve("public/sign-in", `${v}-still.webp`)]) expect(existsSync(f), f).toBe(true);
      expect(files.reduce((n, f) => n + statSync(f).size, 0)).toBeLessThan(130_000);
    }
  });
});
