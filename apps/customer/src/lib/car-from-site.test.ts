import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const DAY = 24 * 60 * 60 * 1000;
function browser(search = "", storage = new Map<string, string>()) {
  const localStorage = { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) };
  return { w: { location: { search }, localStorage }, storage };
}
async function open(w: unknown) { vi.resetModules(); vi.stubGlobal("window", w); return await import("./car-from-site"); }
afterEach(() => vi.unstubAllGlobals());

describe("the car picked on the website", () => {
  it("is kept, and the page to return to after sign-in does not carry it", async () => {
    const m = await open(browser("?home=paint&family=PPF&carMake=Maruti+Suzuki&carModel=Swift&carColour=Red").w);
    expect(m.carFromSite()).toEqual({ make: "Maruti Suzuki", model: "Swift", colour: "Red" });
    expect(m.withoutCar("?home=paint&family=PPF&carMake=Maruti+Suzuki&carModel=Swift&carColour=Red")).toBe("?home=paint&family=PPF");
    expect(m.withoutCar("?carMake=Tata")).toBe("");
  });
  it("lasts a week, survives sign-in and is forgotten once a car is saved", async () => {
    const { w, storage } = browser("?carMake=Tata&carModel=Punch&carColour=White");
    await open(w);
    const later = await open(browser("", storage).w);
    expect(later.carFromSite(Date.now() + 6 * DAY)?.model).toBe("Punch");
    expect(later.carFromSite(Date.now() + 8 * DAY)).toBeNull();
    later.clearCarFromSite();
    expect(later.carFromSite()).toBeNull();
  });
  it("ignores anything that is not a car name", async () => {
    for (const bad of ["<img src=x>", "a".repeat(60), "https://evil.test", ""]) {
      expect((await open(browser(`?carMake=${encodeURIComponent(bad)}&carModel=Swift`).w)).carFromSite(), bad).toBeNull();
    }
  });
  it("does nothing on an ordinary link or without a browser", async () => {
    const { w, storage } = browser("?home=paint");
    expect((await open(w)).carFromSite()).toBeNull();
    expect(storage.size).toBe(0);
    expect((await open(undefined)).carFromSite()).toBeNull();
  });
  it("is read before the sign-in guard and fills in Add a car", () => {
    const layout = readFileSync("src/app/_layout.tsx", "utf8");
    expect(layout.indexOf('"../lib/car-from-site"')).toBeGreaterThan(0);
    expect(layout.indexOf('"../lib/car-from-site"')).toBeLessThan(layout.indexOf("NavigationGuard"));
    const add = readFileSync("src/app/(tabs)/garage/add.tsx", "utf8");
    expect(add).toContain("carFromSite()");
    expect(add).toContain("clearCarFromSite()");
  });
});
