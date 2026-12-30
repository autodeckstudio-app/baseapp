import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, expect, it } from "vitest";
import { isChunkLoadFailure, reloadOnceAfterChunkFailure } from "../../../../packages/ui/src/components/route-error";

type FakeWeb = { location?: { href: string; replace: (url: string) => void }; sessionStorage?: unknown };
const g = globalThis as unknown as FakeWeb;

function fakeBrowser(href: string) {
  const store = new Map<string, string>();
  const replaced: string[] = [];
  g.location = { href, replace: (url: string) => replaced.push(url) };
  g.sessionStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  };
  return { replaced, store };
}

afterEach(() => {
  delete g.location;
  delete g.sessionStorage;
});

it("recognises the errors a browser throws for a chunk the deploy removed", () => {
  expect(isChunkLoadFailure(new TypeError("Failed to fetch dynamically imported module: https://app.autodeck.in/_expo/static/js/web/bookings-abc.js"))).toBe(true);
  expect(isChunkLoadFailure(new Error("Importing a module script failed."))).toBe(true);
  expect(isChunkLoadFailure(new Error("Loading chunk 42 failed."))).toBe(true);
  expect(isChunkLoadFailure(new Error("Network request failed"))).toBe(false);
  expect(isChunkLoadFailure(undefined)).toBe(false);
});

it("reloads once with a cache-busting query and never loops inside the recovery window", () => {
  const page = fakeBrowser("https://app.autodeck.in/bookings?tab=past#top");
  expect(reloadOnceAfterChunkFailure()).toBe(true);
  expect(page.replaced).toHaveLength(1);
  expect(page.replaced[0] ?? "").toMatch(/^https:\/\/app\.autodeck\.in\/bookings\?tab=past&reload=\d+$/);
  // The reload did not help: the same failure arrives again straight away and must not reload a second time.
  expect(reloadOnceAfterChunkFailure()).toBe(false);
  // A later failure, after the window, recovers again.
  page.store.set("autodeck-chunk-recovery-at", String(Date.now() - 11_000));
  expect(reloadOnceAfterChunkFailure()).toBe(true);
});

it("does nothing where there is no browser to reload", () => {
  expect(reloadOnceAfterChunkFailure()).toBe(false);
});

/** The script in the page itself, as a browser runs it, told that one file did not load. */
function pageAfterLosing(app: string, tag: string, src: string): string[] {
  const html = readFileSync(resolve(process.cwd(), "..", app, "public/index.html"), "utf8");
  const script = /<script id="chunk-recovery">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
  const heard = new Map<string, (event: unknown) => void>(), went: string[] = [];
  new Function("window", "location", "sessionStorage", script)(
    { addEventListener: (name: string, fn: (event: unknown) => void) => void heard.set(name, fn) },
    { href: "https://app.autodeck.in/book", origin: "https://app.autodeck.in", replace: (url: string) => went.push(url) },
    { getItem: () => null, setItem: () => undefined },
  );
  heard.get("error")?.({ target: { tagName: tag, src } });
  return went;
}

it.each(["customer", "studio"])("the %s page starts over for a file of its own, never for Google's", (app) => {
  expect(pageAfterLosing(app, "SCRIPT", "https://app.autodeck.in/_expo/static/js/web/bookings-abc.js")).toHaveLength(1);
  expect(pageAfterLosing(app, "SCRIPT", "https://apis.google.com/js/api.js")).toEqual([]);
});
