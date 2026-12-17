import { describe, expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
import { safeGiftCheck } from "./gift-check";

describe("safeGiftCheck", () => {
  it("keeps only the floor fields", () => {
    const out = safeGiftCheck({ state: "unused", amountPaise: 49900, tail: "AB23", serviceName: "Foam wash", expiresAt: "2027-01-10T00:00:00Z", buyerId: "secret", claimedBy: "x" });
    expect(out).toEqual({ state: "unused", amountPaise: 49900, tail: "AB23", serviceName: "Foam wash", expiresAt: "2027-01-10T00:00:00Z" });
  });
  it("rejects a bad answer", () => {
    expect(() => safeGiftCheck({ state: "weird", amountPaise: 1, tail: "AB23" })).toThrow();
    expect(() => safeGiftCheck({ state: "unused", amountPaise: 1.5, tail: "AB23" })).toThrow();
    expect(() => safeGiftCheck(null)).toThrow();
  });
});
