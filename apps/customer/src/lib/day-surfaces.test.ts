import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(`${__dirname}/../${f}`, "utf8");

describe("Day surfaces are never the night colour", () => {
  it('approved pale card and ground stay in the light colour family',()=>{expect(read('lib/customer-glacier.ts')).toContain("canvas:customerSurface.canvas");expect(read('lib/customer-glacier.ts')).toContain("surface:customerSurface.panel");expect(read('lib/raised.ts')).toContain('backgroundColor: c.surface')});
  it("glassPane delegates to the customer mode-aware material",()=>{
    expect(read("lib/glass-pane.ts")).toContain("raised(light?'light':'night').card");
    expect(read("lib/raised.ts")).toContain("backgroundColor: c.surface");
  });
  it("Home never calls glassPane without the mode", () => {
    expect(read("ui/HomeScene.tsx")).not.toMatch(/glassPane\(\)/);
  });
});
