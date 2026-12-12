import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// JSX text does not decode "·"-style escapes: they render as the literal backslash text.
// Dec 2026: quote history rows showed "·" on live in customer and admin. Use the character itself.
const root = join(__dirname, "../../../..");
const files: string[] = [];
const walk = (dir: string) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (f === "node_modules") continue; if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".tsx") && !/\.test\.tsx$/.test(p)) files.push(p); } };
for (const app of ["customer", "studio", "admin"]) walk(join(root, "apps", app, "src"));

it("no unicode escape sits in JSX text", () => {
  const bad: string[] = [];
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(/(?:\}|>)[^"'`{}<>\n]*\\u[0-9a-fA-F]{4}[^"'`{}<>\n]*(?:\{|<)/g)) {
      if (m[0].endsWith("{") && s[m.index! + m[0].length - 2] === "$") continue; // template literal ${...}
      bad.push(f.slice(root.length) + ": " + m[0]);
    }
  }
  expect(bad).toEqual([]);
});
