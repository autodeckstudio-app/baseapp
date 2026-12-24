// Guard: on a phone the bottom bar must never cover the last content at maximum scroll.
// The bar is 48px high and sits 10px above the safe area (58px), so the page keeps more than that free.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./frame.css", import.meta.url), "utf8");
const phone = css.slice(css.indexOf("@media (max-width: 860px)"));

describe("phone bottom bar clearance", () => {
  it("leaves the bar and at least 16px free under the page, plus the safe area", () => {
    const bar = phone.match(/\.of-nav \{[^}]*bottom: calc\((\d+)px \+ env\(safe-area-inset-bottom\)\)[^}]*height: (\d+)px/);
    const page = phone.match(/\.of-main \{ padding: 0 var\(--of-side\) calc\((\d+)px \+ env\(safe-area-inset-bottom\)\)/);
    expect(bar, "bottom bar rule not found").toBeTruthy();
    expect(page, "page padding rule not found").toBeTruthy();
    expect(Number(page![1])).toBeGreaterThanOrEqual(Number(bar![1]) + Number(bar![2]) + 16);
  });
});
