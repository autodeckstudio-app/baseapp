import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Guard: every app must skip Vercel builds when nothing it uses changed.
// Builds are capped, so an app without this rule burns the cap on every push.
const root = join(__dirname, "../../../..");

describe("vercel ignored-build rule", () => {
  it("has the shared script", () => {
    expect(existsSync(join(root, "scripts/vercel-ignore.sh"))).toBe(true);
  });
  for (const app of ["customer", "admin", "studio", "site"]) {
    it(`${app} uses ignoreCommand`, () => {
      const cfg = JSON.parse(readFileSync(join(root, `apps/${app}/vercel.json`), "utf8"));
      expect(cfg.ignoreCommand).toBe(`bash ../../scripts/vercel-ignore.sh ${app}`);
    });
  }
  it("builds (never guesses HEAD~1) when the base commit is unknown", () => {
    const s = readFileSync(join(root, "scripts/vercel-ignore.sh"), "utf8");
    // Guard intent unchanged: the skip/build diff base is always VERCEL_GIT_PREVIOUS_SHA,
    // verified by cat-file, and a missing base BUILDS. No skip decision may diff against
    // HEAD~1/HEAD^ (a multi-commit push would then skip an app whose changes sit further back).
    expect(s).not.toMatch(/git diff[^\n]*HEAD[~^]/);
    expect(s).toMatch(/cat-file -e[^\n]*\|\| exit 1/);
    expect(s).not.toMatch(/HEAD[~^]/);
  });
  it("has no per-branch release fencing (retired; CLAUDE.md)", () => {
    const s = readFileSync(join(root, "scripts/vercel-ignore.sh"), "utf8");
    expect(s).not.toMatch(/VERCEL_GIT_COMMIT_REF/);
    expect(s.match(/^#!/gm)).toHaveLength(1);
  });
  it("never builds for docs, functions or rules alone", () => {
    const s = readFileSync(join(root, "scripts/vercel-ignore.sh"), "utf8");
    expect(s.split("\n").filter((l) => /paths=/.test(l)).join()).not.toMatch(/functions|rules/);
    expect(s).toMatch(/\\\.md\$/);
  });
});
