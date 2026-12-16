import { describe, expect, it } from "vitest";
import { homeSummary, summaryLine } from "./root-summary";
import type { MenuService } from "./model";

const svc = (id: string, home: MenuService["customerMenu"]["home"], active = true) => ({ id, name: id, active, basePrice: 0, currency: "INR", estimatedDurationMinutes: 60, customerMenu: { home, family: "x", priceMode: "fixed" }, vehicleCategoryPricing: [] }) as MenuService;
const prices: Record<string, string> = { a: "₹900", b: "From ₹600", c: "Quote on request", d: "Checking price…", e: "₹100" };
const price = (s: MenuService) => prices[s.id] ?? "";

describe("Services landing summaries", () => {
  it("counts active options in an area and takes the lowest real price", () => {
    const list = [svc("a", "washing"), svc("b", "washing"), svc("c", "washing"), svc("e", "washing", false), svc("d", "paint")];
    expect(homeSummary(list, price, "washing")).toEqual({ count: 3, from: "₹600" });
    expect(summaryLine(homeSummary(list, price, "washing"))).toBe("3 options · from ₹600");
  });
  it("never shows a quote or a loading label as a price", () => {
    const list = [svc("c", "modifications"), svc("d", "modifications")];
    expect(summaryLine(homeSummary(list, price, "modifications"))).toBe("2 options · priced after a look");
  });
  it("an empty area says to ask, not zero options", () => {
    expect(summaryLine(homeSummary([], price, "garage"))).toBe("Ask us");
  });
});
