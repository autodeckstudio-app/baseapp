import { describe, expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ db: {}, functions: {} }));
vi.mock("./expected-visits", () => ({ getExpectedVisits: vi.fn() }));
import { bookingCode } from "@autodeck/core";
import { codeKind } from "./code-kind";

describe("one box for every code", () => {
  it("knows a booking, with or without AD", () => {
    const code = bookingCode("some-booking-id");
    expect(codeKind(code)).toEqual({ kind: "booking", code });
    expect(codeKind(code.replace(/^AD-?/, "").toLowerCase())?.kind).toBe("booking");
  });
  it("knows a gift and a store order", () => {
    expect(codeKind("gw-abcd-2345")?.kind).toBe("gift");
    expect(codeKind(" 6103 ")).toEqual({ kind: "order", code: "6103" });
    expect(codeKind("AD-S-001042")).toEqual({ kind: "order", code: "001042" });
  });
  it("says no to anything else", () => {
    expect(codeKind("")).toBeNull();
    expect(codeKind("hello")).toBeNull();
    expect(codeKind("12")).toBeNull();
  });
});
