import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Guard: a browser holding an older page must never receive the app shell in place of a chunk it asked for.
// A missing /_expo/static file used to come back as index.html with a one-year immutable cache, which showed a blank screen.
const root = join(__dirname, "..", "..", "..");

type Rewrite = { source: string; destination: string };
type Header = { source: string; headers: { key: string; value: string }[] };

/** The catch-all is a single :path(...) parameter; compile it the way Vercel compiles a route source. */
function catchAllPattern(source: string): RegExp {
  const prefix = "/:path(";
  expect(source.startsWith(prefix)).toBe(true);
  expect(source.endsWith(")")).toBe(true);
  return new RegExp(`^/(?:${source.slice(prefix.length, -1)})$`);
}

for (const app of ["customer", "studio"]) {
  describe(`${app} vercel.json routing`, () => {
    const config = JSON.parse(readFileSync(join(root, app, "vercel.json"), "utf8")) as { rewrites: Rewrite[]; headers: Header[] };
    const catchAll = config.rewrites[config.rewrites.length - 1]!;

    it("serves the app shell for routes and never for a path with a file extension", () => {
      const pattern = catchAllPattern(catchAll.source);
      for (const route of ["/", "/bookings", "/garage/car-1", "/catalogue/ppf"]) expect(pattern.test(route)).toBe(true);
      for (const asset of ["/_expo/static/js/web/entry-abc.js", "/_expo/static/css/app.css", "/assets/logo.png", "/missing.png", "/robots.txt"]) {
        expect(pattern.test(asset)).toBe(false);
      }
    });

    it("keeps immutable caching for real asset files only", () => {
      const immutable = config.headers.filter((h) => h.headers.some((v) => v.key === "Cache-Control" && v.value.includes("immutable")));
      expect(immutable.length).toBeGreaterThan(0);
      for (const rule of immutable) {
        // An asset rule must require an extension, so HTML can never inherit the one-year cache.
        expect(rule.source).toContain("\\.[A-Za-z0-9]+");
        expect(rule.source).not.toBe("/(.*)");
      }
      const html = config.headers.filter((h) => h.headers.some((v) => v.key === "Cache-Control" && v.value.includes("must-revalidate")));
      expect(html.map((h) => h.source)).toEqual(expect.arrayContaining(["/:page(.*\\.html)", "/"]));
    });
  });
}
