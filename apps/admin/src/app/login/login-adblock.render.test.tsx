import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Ad blockers (EasyList) hide elements whose class is ".ad-root", ".ad-bg", ".ad-grid" and
// similar. The sign-in screen used those names, so with AdBlock Plus on, Admin showed a blank page.
describe("sign-in screen survives ad blockers", () => {
  const src = readFileSync(`${__dirname}/../../../../../packages/ui/src/web/LoginShowcase.tsx`, "utf8");
  it("uses no class name that starts with ad-", () => {
    const classes = [...src.matchAll(/className:\s*"([^"]*)"/g)].flatMap((m) => m[1]!.split(/\s+/));
    const selectors = [...src.matchAll(/(?<![\w-])\.([a-zA-Z][\w-]*)\s*[{:,]/g)].map((m) => m[1]!);
    expect(classes.length).toBeGreaterThan(5);
    expect([...classes, ...selectors].filter((c) => /^ad[-_]/.test(c))).toEqual([]);
  });
});
