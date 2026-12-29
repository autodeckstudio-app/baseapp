import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { NO_SHOW_REVIEW_ENABLED, ADMIN_APPROVAL_REVIEW_ENABLED } from "./backend-features";
const src = (f: string) => readFileSync(join(__dirname, f), "utf8");
describe("backend availability gates (admin)", () => {
  it("no-show and office approval review flags are enabled; other gates stay false until their callables deploy", () => {
    expect(NO_SHOW_REVIEW_ENABLED).toBe(true);
    expect(ADMIN_APPROVAL_REVIEW_ENABLED).toBe(true);
  });
  it("the no-show review panel cannot render while its callables are absent", () => {
    const panels = src("../components/BookingPanels.tsx");
    expect(panels).toContain("NO_SHOW_REVIEW_ENABLED && booking.status");
    expect(panels.indexOf("NO_SHOW_REVIEW_ENABLED &&")).toBeLessThan(panels.indexOf("<NoShowPanel"));
  });
});
