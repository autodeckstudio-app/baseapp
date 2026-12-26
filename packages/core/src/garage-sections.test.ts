import { describe, expect, it } from "vitest";
import { MENU_GROUPS } from "./menu.js";

describe("garage sections", () => {
  it("garage group stays mixed so Repairs can be quote only", () => {
    expect(MENU_GROUPS.find((g) => g.key === "garage")?.pricing).toBe("mixed");
  });
});
