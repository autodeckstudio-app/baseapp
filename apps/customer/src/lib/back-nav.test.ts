import { describe, it, expect } from "vitest";
import { backFallback, collapseStaleBookEntries } from "./back-nav";

describe("back navigation coverage", () => {
  it("shows no Back on tab roots", () => {
    for (const s of [["(tabs)"], ["(tabs)", "index"], ["(tabs)", "bookings"], ["(tabs)", "bookings", "index"], ["(tabs)", "garage"], ["(tabs)", "profile"], ["(tabs)", "catalogue"]]) expect(backFallback(s)).toBeNull();
  });
  it("shows Back on drill-downs and secondary roots, including gifts", () => {
    expect(backFallback(["(tabs)", "garage", "[id]"])).toBe("/(tabs)/garage");
    expect(backFallback(["(tabs)", "bookings", "[id]"])).toBe("/(tabs)/bookings");
    expect(backFallback(["(tabs)", "invoice", "[number]"])).toBe("/(tabs)/bookings");
    expect(backFallback(["(tabs)", "book", "[serviceId]"])).toBe("/(tabs)/catalogue");
    expect(backFallback(["(tabs)", "book", "confirm"])).toBe("/(tabs)/catalogue");
    expect(backFallback(["(tabs)", "approvals", "[id]"])).toBe("/(tabs)/bookings");
    expect(backFallback(["(tabs)", "membership"])).toBe("/(tabs)/profile");
    expect(backFallback(["(tabs)", "gifts"])).toBe("/(tabs)");
    expect(backFallback(["(tabs)", "help"])).toBe("/(tabs)");
  });
  it("shows Back on top-level sell, services and shop", () => {
    expect(backFallback(["sell"])).toBe("/(tabs)/cars");
    expect(backFallback(["services"])).toBe("/(tabs)/catalogue");
    expect(backFallback(["shop"])).toBe("/(tabs)");
    expect(backFallback(["preview"])).toBeNull();
  });
});

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
describe("the list of every visit", () => {
  it("has the shared Back only, no second way back in the page", () => {
    const s = readFileSync(join(__dirname, "../app/(tabs)/garage/history.tsx"), "utf8");
    expect(s).toContain("<Screen");
    expect(s).not.toContain("Back to garage");
    expect(backFallback(["(tabs)", "garage", "history"])).toBe("/(tabs)/garage");
    expect(s).not.toContain('router.push("/(tabs)/garage")');
  });
});

describe("cold-load fallbacks point at routes that exist", () => {
  it("every fallback target has an index screen or is a tab root", () => {
    const base = join(__dirname, "../app/(tabs)");
    for (const segs of [["(tabs)", "book", "[serviceId]"], ["(tabs)", "approvals", "[id]"], ["(tabs)", "invoice", "[number]"], ["(tabs)", "garage", "[id]"], ["(tabs)", "bookings", "[id]"], ["(tabs)", "membership", "current"], ["(tabs)", "catalogue", "[id]"], ["(tabs)", "gifts"], ["(tabs)", "notifications"], ["(tabs)", "cars", "[id]"]]) {
      const t = backFallback(segs)!.replace("/(tabs)/", "").replace("/(tabs)", "");
      const ok = t === "" || existsSync(join(base, t, "index.tsx")) || existsSync(join(base, `${t}.tsx`));
      expect(ok, `${segs.join("/")} -> ${t}`).toBe(true);
    }
  });
});

describe("tab navigator history", () => {
  it("Tabs uses backBehavior=history so Back returns to the page the user came from, not the first tab", () => {
    const s = readFileSync(join(__dirname, "../app/(tabs)/_layout.tsx"), "utf8");
    expect(s).toMatch(/<Tabs backBehavior="history"/);
  });
});

describe("stale Book entries", () => {
  const r = (name: string, key: string) => ({ name, key });
  it("keeps only the new page when it opens over an older Book page (Ceramic over Full detail wash)", () => {
    const out = collapseStaleBookEntries({ index: 1, routes: [r("[serviceId]", "full"), r("[serviceId]", "ceramic")] });
    expect(out).toEqual({ index: 0, routes: [r("[serviceId]", "ceramic")] });
  });
  it("also drops an older Confirm left under a new Book page", () => {
    const out = collapseStaleBookEntries({ index: 2, routes: [r("[serviceId]", "a"), r("confirm", "c"), r("[serviceId]", "b")] });
    expect(out?.routes).toEqual([r("[serviceId]", "b")]);
  });
  it("does nothing for a clean stack, for Confirm on top, or for a missing state", () => {
    expect(collapseStaleBookEntries({ index: 0, routes: [r("[serviceId]", "a")] })).toBeNull();
    expect(collapseStaleBookEntries({ index: 1, routes: [r("[serviceId]", "a"), r("confirm", "c")] })).toBeNull();
    expect(collapseStaleBookEntries(undefined)).toBeNull();
  });
});

describe("tab roots are navigated, never pushed", () => {
  it("no router.push to a single-segment tab root anywhere in the app", () => {
    const { execSync } = require("node:child_process");
    const out = execSync(
      `grep -rEn 'router\\.push\\(["'"'"']/\\(tabs\\)/[a-z-]+["'"'"']\\)' src/app --include='*.tsx' --exclude='*test*' || true`,
      { cwd: join(__dirname, "../..") }
    ).toString();
    // A push stacks the tab over whatever its nested navigator preserved, so Back
    // lands on a stale page (Home > Buy a car > Back wrongly opened Sell a car).
    expect(out.trim()).toBe("");
  });
  it("visited tabs stay mounted so Back restores scroll position", () => {
    const s = readFileSync(join(__dirname, "../app/(tabs)/_layout.tsx"), "utf8");
    expect(s).toContain("detachInactiveScreens: false");
  });
});
describe('quote secondary roots',()=>{it('quote inbox/request have Back to catalogue only for directentry fallback',()=>{expect(backFallback(['(tabs)','quotes'])).toBe('/(tabs)/catalogue');expect(backFallback(['(tabs)','quote-request'])).toBe('/(tabs)/catalogue')})});

describe("every screen has a way back", () => {
  // Walks every route file in the tab group. Only the five tab roots may go without Back,
  // and every cold-load parent must be a screen that exists.
  const base = join(__dirname, "../app/(tabs)");
  const routes: string[][] = [];
  const walk = (dir: string, segs: string[]) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) { walk(full, [...segs, name]); continue; }
      if (!name.endsWith(".tsx") || name.includes(".test.") || name === "_layout.tsx") continue;
      routes.push(["(tabs)", ...segs, name.replace(/\.tsx$/, "")]);
    }
  };
  walk(base, []);
  const exists = (t: string) => t === "" || existsSync(join(base, t, "index.tsx")) || existsSync(join(base, `${t}.tsx`));
  it("finds the route files", () => expect(routes.length).toBeGreaterThan(40));
  for (const segs of routes) {
    const isTabRoot = (segs.length === 2 && ["index", "bookings", "catalogue", "garage", "profile"].includes(segs[1]!)) || (segs.length === 3 && segs[2] === "index" && ["bookings", "catalogue", "garage"].includes(segs[1]!));
    it(`${segs.slice(1).join("/")} ${isTabRoot ? "is a tab root" : "shows Back to a real screen"}`, () => {
      const f = backFallback(segs);
      if (isTabRoot) { expect(f).toBeNull(); return; }
      expect(f, "no Back").not.toBeNull();
      expect(exists(f!.replace("/(tabs)/", "").replace("/(tabs)", "")), `parent ${f} is not a screen`).toBe(true);
    });
  }
});
