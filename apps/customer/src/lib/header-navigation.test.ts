import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

// Help lives beside Notifications; neither header exposes a menu.
describe("header navigation and the Cars screen", () => {
  it("shared and Home headers expose Help without a profile menu", () => {
    // Home uses the same top bar as every page. The profile lives in the bottom bar only, never twice.
    expect(read("ui/HomeScene.tsx")).toContain("<AppBarView ");
    expect(read("ui/HomeScene.tsx")).not.toContain("Your account");
    for (const file of ["ui/AppBarView.tsx"]) {
      const source = read(file);
      expect(source).toContain('accessibilityLabel="Help & contact"');
      expect(source).toContain('Notifications');
    }
  });
  it("buying and selling are one page: your own cars first, every car next, one way to sell", () => {
    const hub = read("ui/CarsHub.tsx");
    expect(hub.indexOf('name="Your cars for sale"')).toBeGreaterThan(0);
    expect(hub.indexOf('name="Your cars for sale"')).toBeLessThan(hub.indexOf("<CarCard key"));
    expect(hub.match(/label: "Sell my car"/g)).toHaveLength(1);
    expect(hub).not.toContain("TabPills");
    expect(read("app/(tabs)/cars/index.tsx")).toContain("<CarsHub");
  });
  it("the result count uses the right verb for one car", () => {
    const hub = read("ui/CarsHub.tsx");
    expect(hub).toContain('shown.length === 1 ? "car" : "cars"');
  });
  it("car photos come only from the listing: no stock, generated or fallback image, and a missing photo says so", () => {
    const hub = read("ui/CarsHub.tsx");
    expect(hub).not.toMatch(/imagery|stock\/|generated|CarThumb|require\(/);
    expect(hub).toContain('accessibilityLabel="No photo"');
    expect(hub.match(/photoUrls\[0\]/g)?.length).toBe(2);
  });
});
