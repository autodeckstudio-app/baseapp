import { describe, expect, it } from "vitest";
import { Glide, LENS, PLACES, POSES, lightsFor, hourOf, matrix, project, reach, type Spot } from "./world-space";

const SPOTS = Object.keys(POSES) as Spot[], W = 360, H = 740;

describe("the studio hall on a phone", () => {
  it("the painted hall and the pictures laid over it agree on where a point is", () => {
    for (const s of SPOTS) for (const at of [[0, 0, 0], [0.9, 1, 1.2]] as const) {
      const p = POSES[s], dot = project(p, W, H, at);
      if (!dot.on) continue;
      const m = matrix(p, W, H), [x, y, z] = at, row = (r: number) => m[r]! * x + m[4 + r]! * y + m[8 + r]! * z + m[12 + r]!;
      expect(((row(0) / row(3) + 1) / 2) * W, s).toBeCloseTo(dot.x, 1);
      expect(((1 - row(1) / row(3)) / 2) * H, s).toBeCloseTo(dot.y, 1);
    }
  });
  it("the whole car fits wherever it is the subject, and above a sheet it stands clear of the edge", () => {
    for (const s of ["home", "cars"] as const) expect(4.35 * project(POSES[s], W, H, [0, 0, 0]).k, s).toBeLessThan(W);
    const sheet = Math.min(0.23 * H, 190), ground = project(POSES.book, W, H, [0, 0, 0]), roof = project(POSES.book, W, H, [0, 0, 1.7]);
    expect(ground.y).toBeLessThan(sheet + 24); expect(roof.y).toBeGreaterThan(16);
  });
  it("the names of the Store and the Club stand inside the screen, on their own side, over the car", () => {
    for (const [w, h] of [[360, 640], [360, 780], [412, 915], [1280, 800]] as const) {
      const store = project(POSES.home, w, h, PLACES.store), club = project(POSES.home, w, h, PLACES.club);
      expect(store.on && club.on).toBe(true);
      expect(store.x).toBeGreaterThan(40); expect(club.x).toBeLessThan(w - 40); expect(club.x - store.x).toBeGreaterThan(120);
      expect(store.y).toBeGreaterThan(64);
    }
  });
  it("a wider screen shows more hall, never a bigger car", () => {
    expect(reach(1600, 1000)).toBe(620 / 2 / LENS);
  });
  it("the light follows the hour that was picked and the level a page asks for", () => {
    expect([hourOf("09:30"), hourOf("14:00"), hourOf("18:00")]).toEqual(["morning", "midday", "evening"]);
    expect(lightsFor("home", 1)[0]).toBeGreaterThan(lightsFor("home", 0.4)[0]); expect(lightsFor("home", 0.4)[0]).toBeGreaterThan(lightsFor("home", 0)[0]);
    // It is a bright place: even the softest light leaves it day.
    expect(lightsFor("home", 0)[0]).toBeGreaterThan(0.6);
  });
  it("travel arrives without swinging past", () => {
    const g = new Glide(0, 0, 0.5); g.to = 10;
    let last = 0;
    for (let i = 0; i < 300; i++) { g.step(1 / 60); expect(g.at).toBeGreaterThanOrEqual(last - 1e-6); expect(g.at).toBeLessThanOrEqual(10.001); last = g.at; }
    expect(last).toBeCloseTo(10, 1);
  });
});
