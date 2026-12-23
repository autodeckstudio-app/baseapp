import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(`${__dirname}/../${p}`, "utf8");
describe("Profile (concept A)", () => {
  const src = read("app/(tabs)/profile.tsx");
  it("rows sit on the page without a box, and the customer is the one page heading", () => {
    expect(src).not.toContain("glassPane(");
    expect(read("ui/ProfileHero.tsx")).toContain("<FilmCard");
    expect(src).not.toContain("<PageHeader");
    expect(src).toContain('appBar="You"'); // phase 3 design: the page is called You
  });
  it("each thing appears once, in order: identity, list, sign out", () => {
    expect(src).not.toContain('title="Help & contact"');
    const order = ["<ProfileHero", "<LicenceSection", "Delete my account", "<LegalLinks"];
    const pos = order.map((o) => src.indexOf(o));
    expect(pos.every((x) => x > 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    for (const o of ["<LegalLinks", "<ProfileHero"]) expect(src.split(o).length - 1).toBe(1);
  });
  it("no tilted card, no 3D shadow, no orange text links, no member tiles", () => {
    const h = read("ui/ProfileHero.tsx");
    expect(h).not.toMatch(/rotate|AUTODECK MEMBER|boxShadow/);
    expect(h).not.toContain("#EC8638");
  });
});
