import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Scene, World } from "./world";
import { forgetCar, headFor, joinWorld, lastCar, pageScrolled, showCar, turnTo, wantedScene, wish } from "./world-state";

const said: Array<Partial<Scene>> = [], cars: unknown[] = [];
const world = { go: (s: Partial<Scene>) => { said.push(s); }, lift: () => undefined, car: (c: unknown) => { cars.push(c); } } as unknown as World;
const soon = () => new Promise<void>((ok) => { setTimeout(ok); });
const kept = new Map<string, string>();
beforeEach(() => { said.length = 0; cars.length = 0; kept.clear(); vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } }); });
afterEach(() => { forgetCar(); joinWorld(null); vi.unstubAllGlobals(); });

it("a page's own place beats the plain frame around it, whichever spoke last", () => {
  const own = wish({ spot: "club", dim: 0 }), frame = wish({ spot: "quiet", dim: 0.6 }, 0);
  expect(wantedScene()).toMatchObject({ spot: "club", dim: 0 });
  own(); expect(wantedScene()).toMatchObject({ spot: "quiet", dim: 0.6 });
  frame();
});
it("between two pages the hall stays where it is, and a page that scrolls dims it", async () => {
  joinWorld(world);
  const home = wish({ spot: "home", dim: 0 }); await soon();
  const before = said.length; home(); await soon();
  expect(said.length).toBe(before);
  const bay = wish({ spot: "bay", dim: 0 }); await soon();
  pageScrolled(400); await soon();
  expect(said[said.length - 1]!.dim).toBeGreaterThan(0.3);
  pageScrolled(0); bay();
});
it("the next car comes from the side it was pulled from, and a customer's own photo is never kept on the phone", () => {
  joinWorld(world);
  showCar("/cars/cut/city-red.webp"); turnTo(1); showCar("https://files/own.webp");
  expect(cars).toEqual([{ src: "/cars/cut/city-red.webp", from: 0 }, { src: "https://files/own.webp", from: 1 }]);
  expect(lastCar()).toBe("/cars/cut/city-red.webp");
  forgetCar(); expect(lastCar()).toBeNull();
});
it("a tap sets the camera off before the next page is there, and that page then decides", async () => {
  joinWorld(world);
  const home = wish({ spot: "home" }); await soon();
  headFor("club"); await soon(); expect(said[said.length - 1]!.spot).toBe("club");
  const bay = wish({ spot: "bay" }); await soon(); expect(said[said.length - 1]!.spot).toBe("bay");
  bay(); home();
});
