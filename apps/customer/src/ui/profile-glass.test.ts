import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(`${__dirname}/../${p}`, "utf8");
describe("You page", () => {
  const src = read("app/(tabs)/profile.tsx");
  it("opens with the Club, then the customer, then one list, then the legal links, each once", () => {
    expect(src).toContain('appBar="You"');
    const order = ["<ObjectScene", "<ProfileHero", 'testID="you-licence"', 'testID="you-help"', 'testID="you-settings"', "<LegalLinks"];
    const pos = order.map((o) => src.indexOf(o));
    expect(pos.every((x) => x > 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    for (const o of order) expect(src.split(o).length - 1).toBe(1);
  });
  it("name, licence, sign out and delete live in Settings, in that order", () => {
    const a = read("ui/AccountSection.tsx");
    const pos = ["Your name", "<LicenceSection", "{children}", "Sign out of AutoDeck", "Delete my account"].map((o) => a.indexOf(o));
    expect(pos.every((x) => x > 0)).toBe(true);
    expect([...pos].sort((x, y) => x - y)).toEqual(pos);
  });
  it("no tilted card, no 3D shadow, no member tiles", () => {
    expect(read("ui/ProfileHero.tsx")).not.toMatch(/rotate|AUTODECK MEMBER|boxShadow/);
  });
});
