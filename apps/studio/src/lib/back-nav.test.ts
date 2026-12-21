import { describe, expect, it } from "vitest";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { studioBackFallback } from "./back-nav";

const TABS = join(__dirname, "..", "app", "(tabs)");
const screens = readdirSync(TABS)
  .filter((f) => f.endsWith(".tsx") && !f.includes(".test.") && f !== "_layout.tsx")
  .map((f) => f.replace(/\.tsx$/, ""));

describe("every Studio screen has a way back", () => {
  it("finds the screens", () => expect(screens.length).toBeGreaterThan(10));

  it("tab roots draw no Back (the bottom bar reaches them)", () => {
    for (const r of ["index", "bays", "walkin", "account"]) expect(studioBackFallback(["(tabs)", r])).toBeNull();
    expect(studioBackFallback(["(tabs)", "lookup"])).toBeNull();
  });

  it("every other screen shows Back with a real parent", () => {
    const roots = new Set(["index", "bays", "walkin", "account"]);
    for (const s of screens.filter((x) => !roots.has(x))) {
      const to = studioBackFallback(["(tabs)", s]);
      expect(to, s).not.toBeNull();
      const parent = to!.replace("/(tabs)", "").replace(/^\//, "") || "index";
      expect(screens.includes(parent) || parent === "lookup", `${s} -> ${to}`).toBe(true);
    }
  });

  it("stack screens leave Back to their own header", () => {
    expect(studioBackFallback(["(tabs)", "jobs", "[id]"])).toBeNull();
    expect(studioBackFallback(["(tabs)", "lookup", "vehicle", "[id]"])).toBeNull();
  });
});
