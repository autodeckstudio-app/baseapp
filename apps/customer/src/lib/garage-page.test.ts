import { describe, expect, it } from "vitest";
import type { Service } from "@autodeck/core";
import { checkupNote, checkupService } from "./garage-page";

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
  it("has no check-up when the price list has none", () => {
    expect(checkupService([list[0]!])).toBeNull();
  });
  it("writes a short note for the studio", () => {
    expect(checkupNote(["Brakes", "Noise"], "  Squeak in the morning ")).toBe("Check-up: Brakes, Noise. Squeak in the morning");
    expect(checkupNote([], "")).toBe("");
    expect(checkupNote([], "x".repeat(600))).toHaveLength(500);
  });
});
