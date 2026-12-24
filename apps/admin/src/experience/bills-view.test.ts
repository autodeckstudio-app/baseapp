import { describe, expect, it } from "vitest";
import { billWork } from "./InvoicesView";

describe("bill work column", () => {
  it("names up to two jobs, then counts the rest", () => {
    expect(billWork(undefined)).toBe("");
    expect(billWork([{ description: "Foam wash" }])).toBe("Foam wash");
    expect(billWork([{ description: "Detail" }, { description: "Glass coating" }])).toBe("Detail, Glass coating");
    expect(billWork([{ description: "AC service" }, { description: "Brakes" }, { description: "Oil" }])).toBe("AC service +2");
  });
});
