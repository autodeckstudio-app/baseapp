import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

// A phone keeps scripts by name. A release that changes one screen must rename everything that leads to it, and only that.
const root = join(__dirname, "../../../.."), made: string[] = [], H = (c: string) => c.repeat(32), AT = "/_expo/static/js/web/";
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

function release(screens: { bill: string; help: string }, billHash = "b") {
  const dist = mkdtempSync(join(tmpdir(), "names-")), web = join(dist, AT); made.push(dist); mkdirSync(web, { recursive: true });
  const main = `entry-${H("a")}.js`, bill = `[id]-${H(billHash)}.js`, help = `help-${H("c")}.js`;
  writeFileSync(join(dist, "index.html"), `<script src="${AT}${main}" defer></script>`);
  writeFileSync(join(web, main), `load("${AT}${bill}");load("${AT}${help}")`);
  writeFileSync(join(web, bill), screens.bill); writeFileSync(join(web, help), screens.help);
  execFileSync("node", [join(root, "scripts/name-by-content.mjs"), dist], { stdio: "pipe" });
  const names = readdirSync(web), named = (start: string) => names.find((n) => n.startsWith(start))!;
  return { names, main: named("entry-"), bill: named("[id]-"), help: named("help-"), page: readFileSync(join(dist, "index.html"), "utf8"), read: (n: string) => readFileSync(join(web, n), "utf8") };
}

describe("script names follow what is inside", () => {
  const before = release({ bill: "bill 1", help: "help" }), after = release({ bill: "bill 2", help: "help" }, "d");
  it("a changed screen gives the main script a new name too, and leaves other screens kept", () => {
    expect(after.bill).not.toBe(before.bill);
    expect(after.main).not.toBe(before.main);
    expect(after.help).toBe(before.help);
  });
  it("the page and the main script ask for the new names", () => {
    expect(after.page).toContain(AT + after.main);
    expect(after.read(after.main)).toBe(`load("${AT}${after.bill}");load("${AT}${after.help}")`);
  });
  it("the same code gives the same names", () => expect(release({ bill: "bill 1", help: "help" }).names).toEqual(before.names));
  it("both web apps run it on every build", () => {
    for (const app of ["customer", "studio"]) expect(JSON.parse(readFileSync(join(root, `apps/${app}/vercel.json`), "utf8")).buildCommand).toMatch(/expo export --platform web.* && node \.\.\/\.\.\/scripts\/name-by-content\.mjs/);
  });
});
