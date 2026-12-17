import { describe, expect, it } from "vitest";
import { youCounts } from "./you-counts";

describe("You counts", () => {
  it("counts finished visits, bills and visits still to come", () => {
    expect(youCounts([
      { status: "COMPLETED", invoiceId: "i1" },
      { status: "COMPLETED" },
      { status: "CONFIRMED" },
      { status: "ACTIVE", invoiceId: "i2" },
      { status: "CANCELLED" },
    ])).toEqual({ visits: 2, bills: 2, upcoming: 2 });
  });
  it("is all zero for a new customer", () => {
    expect(youCounts([])).toEqual({ visits: 0, bills: 0, upcoming: 0 });
  });
});
