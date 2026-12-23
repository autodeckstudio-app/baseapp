import { describe, expect, it } from "vitest";
import { sameClaims } from "./same-claims";

// Screens re-subscribe their Firestore listeners when the claims object changes. An equal
// claim set must keep the same object, or listeners churn (Firestore "Unexpected state").
describe("sameClaims", () => {
  const a = { role: "admin", tenantId: "t1", studioId: "s1" } as never;
  it("treats equal values as the same, whatever the key order", () => {
    expect(sameClaims(a, { studioId: "s1", tenantId: "t1", role: "admin" } as never)).toBe(true);
  });
  it("sees a real change", () => {
    expect(sameClaims(a, { role: "admin", tenantId: "t2", studioId: "s1" } as never)).toBe(false);
    expect(sameClaims(a, null)).toBe(false);
    expect(sameClaims(null, null)).toBe(true);
  });
});
