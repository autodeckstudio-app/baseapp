// Guard: the alerts button says in words what it does, and says so when the browser blocks alerts.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("./PushAlertsButton.tsx", import.meta.url), "utf8");

describe("push alerts button", () => {
  it("has a bell and visible words", () => {
    expect(src).toContain('<Icon name="bell"');
    expect(src).toContain('"Turn on alerts"');
  });
  it("tells the owner when the browser blocks alerts", () => {
    expect(src).toContain('"Alerts are blocked in this browser"');
  });
});
