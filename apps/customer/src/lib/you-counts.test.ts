import { describe, expect, it } from "vitest";
import { youCounts, youLine } from "./you-counts";

describe("You counts", () => {
  it("counts finished visits and bills, never visits still to come: those are on Bookings", () => {
    expect(youCounts([
      { status: "COMPLETED", invoiceId: "i1" },
      { status: "COMPLETED" },
      { status: "CONFIRMED" },
      { status: "ACTIVE", invoiceId: "i2" },
      { status: "CANCELLED" },
    ])).toEqual({ visits: 2, bills: 2 });
  });
  it("is all zero for a new customer", () => {
    expect(youCounts([])).toEqual({ visits: 0, bills: 0 });
    expect(youLine({ visits: 0, bills: 0 })).toBeNull();
    expect(youLine({ visits: 2, bills: 1 })).toBe("2 visits done, 1 bill");
  });
});
