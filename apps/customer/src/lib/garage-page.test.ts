import { describe, expect, it } from "vitest";
import type { Service } from "@autodeck/core";
import { checkupNote, checkupService, fixedGarageServices, openGarageHome } from "./garage-page";

const svc = (id: string, name: string, extra: Partial<Service> = {}) => ({ id, name, category: "garage", active: true, priceOnRequest: false, ...extra }) as Service;
const list = [
  svc("a", "Wheel alignment and balancing"),
  svc("i", "Multi-point inspection"),
  svc("r", "Repairs and other work (book an inspection)", { priceOnRequest: true }),
  svc("w", "Premium wash", { category: "wash" as Service["category"] }),
  svc("off", "AC check", { active: false }),
];

describe("garage page", () => {
  it("finds the fixed-price check-up, not the quote-only repairs", () => {
    expect(checkupService(list)?.id).toBe("i");
  });
  it("lists other fixed-price garage jobs only", () => {
    expect(fixedGarageServices(list).map((s) => s.id)).toEqual(["a"]);
  });
  it("has no check-up when the price list has none", () => {
    expect(checkupService([list[0]!])).toBeNull();
  });
  it("opens the Garage page only from the Services landing", () => {
    expect(openGarageHome({}, { home: "garage" })).toBe(true);
    expect(openGarageHome({ home: "paint" }, { home: "garage" })).toBe(false);
    expect(openGarageHome({}, { home: "garage", family: "AC care" })).toBe(false);
    expect(openGarageHome({}, { home: "washing" })).toBe(false);
  });
  it("writes a short note for the studio", () => {
    expect(checkupNote(["Brakes", "Noise"], "  Squeak in the morning ")).toBe("Check-up: Brakes, Noise. Squeak in the morning");
    expect(checkupNote([], "")).toBe("");
    expect(checkupNote([], "x".repeat(600))).toHaveLength(500);
  });
});
