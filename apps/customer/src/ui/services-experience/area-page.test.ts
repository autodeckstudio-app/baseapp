import fs from "node:fs"; import path from "node:path";
import { describe, expect, it } from "vitest";
import { areaGroups, brandsOf, groupFor, ladder } from "./area-page";
import { homes, inHome, type MenuService } from "./model";
const all = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../test/fixtures/service-menu-20261122.json"), "utf8")).services as MenuService[];

describe("service area pages", () => {
  it("every active service of every area is in exactly one section", () => {
    for (const home of homes) expect(areaGroups(all, home).flatMap((g) => g.services.map((s) => s.id)).sort(), home).toEqual(inHome(all, home).map((s) => s.id).sort());
  });
  it("a family the menu adds later lands in More instead of disappearing", () => {
    const extra = { ...all[0]!, id: "new", customerMenu: { ...all[0]!.customerMenu, home: "detailing", family: "New surface" } } as MenuService;
    const last = areaGroups([...all, extra], "detailing").at(-1)!;
    expect([last.id, last.services.map((s) => s.id)]).toEqual(["more", ["new"]]);
    expect(groupFor(areaGroups([...all, extra], "detailing"), "New surface")?.id).toBe("more");
  });
  it("an area with nothing to book has no sections", () => expect(areaGroups([], "garage")).toEqual([]));
  it("a saved link opens the section its family is in", () => {
    const g = areaGroups(all, "detailing");
    expect(groupFor(g, "Leather")?.id).toBe("interior"); expect(groupFor(g, undefined)).toBeNull(); expect(groupFor(g, "Nothing")).toBeNull();
  });
  it("one pick per family ladder, and brands are named once", () => {
    const ceramic = areaGroups(all, "paint").find((g) => g.id === "Ceramic")!.services;
    expect([...ladder(ceramic).values()].filter((t) => t === "Recommended")).toHaveLength(1);
    expect(new Set(brandsOf(ceramic)).size).toBe(brandsOf(ceramic).length);
  });
});
