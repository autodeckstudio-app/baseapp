import { describe, expect, it } from "vitest";
import { quoteDraftProblem, quoteDraftSubtotal, rupeesToPaise, QUOTE_LINE_LIMIT } from "./quote-draft.js";

const part = { kind: "part" as const, label: "Brake pads", amountPaise: 250000 };
const labour = { kind: "labour" as const, label: "Fitting", amountPaise: 80000 };

describe("garage quote draft", () => {
  it("adds lines in paise", () => expect(quoteDraftSubtotal([part, labour])).toBe(330000));
  it("accepts complete lines with findings", () => expect(quoteDraftProblem([part, labour], "Front pads worn to 2 mm.")).toBeNull());
  it("needs a line, a description, an amount and findings", () => {
    expect(quoteDraftProblem([], "x")).toContain("at least one");
    expect(quoteDraftProblem([{ ...part, label: "  " }], "x")).toContain("description");
    expect(quoteDraftProblem([{ ...part, amountPaise: 0 }], "x")).toContain("amount");
    expect(quoteDraftProblem([{ ...part, amountPaise: 10.5 }], "x")).toContain("amount");
    expect(quoteDraftProblem([part], " ")).toContain("found");
  });
  it("caps the number of lines", () => expect(quoteDraftProblem(Array(QUOTE_LINE_LIMIT + 1).fill(part), "x")).toContain("up to"));
  it("reads rupees typed by staff", () => {
    expect(rupeesToPaise("1,250.5")).toBe(125050);
    expect(rupeesToPaise("₹ 800")).toBe(80000);
    expect(rupeesToPaise("0")).toBeNull();
    expect(rupeesToPaise("12.345")).toBeNull();
    expect(rupeesToPaise("abc")).toBeNull();
  });
});
