import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const read = (p: string) => readFileSync(`${__dirname}/../${p}`, "utf8");

describe("one car photo source", () => {
  it("Home shows the studio car in the customer's own colour, for every car", () => {
    expect(read("ui/HomeScene.tsx")).toContain("paintOf(car?.colour)");
    expect(read("app/(tabs)/index.tsx")).toMatch(/cars: vehicles\.map\(.*colour: v\.color/);
  });
  it("Edit vehicle uploaders have distinct labels", () => {
    const g = read("app/(tabs)/garage/[id].tsx");
    expect(g).toMatch(/car photo"/);
    expect(g).toMatch(/RC photo"/);
    const labels = [...g.matchAll(/<FileUploader iconOnly label=\{[^}]*"((?:Add|Replace) (?:car|RC) photo)"/g)].map((m) => m[1]);
    expect(labels.length).toBe(2);
  });
});
