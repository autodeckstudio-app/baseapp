import { describe, expect, it } from "vitest";
import { callerAddresses } from "../../middleware/rateLimit.js";

describe("addresses of a caller who is not signed in", () => {
  it("keeps the address the caller claims apart from the one our side recorded", () => {
    expect(callerAddresses({ headers: { "x-forwarded-for": "203.0.113.9, 198.51.100.4" } })).toEqual({ claimed: "203.0.113.9", seen: "198.51.100.4" });
  });
  it("is one address when nothing was added in front", () => {
    expect(callerAddresses({ headers: { "x-forwarded-for": "198.51.100.4" } })).toEqual({ claimed: "198.51.100.4", seen: "198.51.100.4" });
    expect(callerAddresses({ ip: "198.51.100.4" })).toEqual({ claimed: "198.51.100.4", seen: "198.51.100.4" });
  });
  it("never leaves the address empty", () => {
    expect(callerAddresses(undefined)).toEqual({ claimed: "anon", seen: "anon" });
    expect(callerAddresses({ headers: { "x-forwarded-for": " , " } })).toEqual({ claimed: "anon", seen: "anon" });
  });
});
