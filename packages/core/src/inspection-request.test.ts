import { describe, expect, it } from "vitest";
import { canBookFreeInspection, inspectionDays } from "./inspection-request";

const base = { id: "s1", name: "Brake repair", category: "garage", description: "", active: true, priceOnRequest: true } as const;

describe("free garage inspection", () => {
  it("only garage work priced by quote is booked as a free inspection", () => {
    expect(canBookFreeInspection(base as never)).toBe(true);
    expect(canBookFreeInspection({ ...base, priceOnRequest: false } as never)).toBe(false);
    expect(canBookFreeInspection({ ...base, active: false } as never)).toBe(false);
    expect(canBookFreeInspection({ ...base, category: "ppf", name: "Colour PPF" } as never)).toBe(false);
    expect(canBookFreeInspection({ ...base, catalogueEntryKind: "enquiry" } as never)).toBe(false);
    expect(canBookFreeInspection({ ...base, customerMenu: { home: "garage", family: "Repairs", priceMode: "quote", priceNote: "", priceCondition: "", bookingMode: "walk_in" } } as never)).toBe(false);
  });

  it("offers 14 days from the studio's today, across month ends", () => {
    const days = inspectionDays("2026-12-25");
    expect(days).toHaveLength(14);
    expect(days[0]).toBe("2026-12-25");
    expect(days[7]).toBe("2027-01-01");
  });
});
