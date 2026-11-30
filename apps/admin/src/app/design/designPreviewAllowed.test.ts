import { describe, it, expect } from "vitest";
import { designPreviewAllowed } from "./designPreviewAllowed";

describe("design sample screens", () => {
  it("are not served on the live deployment", () => {
    expect(designPreviewAllowed({ VERCEL_ENV: "production" })).toBe(false);
  });
  it("stay available on previews and locally", () => {
    expect(designPreviewAllowed({ VERCEL_ENV: "preview" })).toBe(true);
    expect(designPreviewAllowed({})).toBe(true);
  });
});
