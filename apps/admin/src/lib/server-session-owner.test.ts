import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { extractClaims } from "./server-session";
import { ownerEmail } from "./role-resolver";

// Admin is the owner account only: off the emulator, an admin token needs the owner's verified email.
describe("Admin session: owner only", () => {
  const saved = process.env["FIREBASE_AUTH_EMULATOR_HOST"];
  beforeEach(() => { delete process.env["FIREBASE_AUTH_EMULATOR_HOST"]; });
  afterEach(() => { if (saved === undefined) delete process.env["FIREBASE_AUTH_EMULATOR_HOST"]; else process.env["FIREBASE_AUTH_EMULATOR_HOST"] = saved; });
  const base = { role: "admin", tenantId: "t" };
  it("accepts the owner's verified email", () => {
    expect(extractClaims({ ...base, email: ownerEmail(), email_verified: true })?.role).toBe("admin");
  });
  it("refuses any other or unverified email", () => {
    expect(extractClaims({ ...base, email: "someone@example.com", email_verified: true })).toBeNull();
    expect(extractClaims({ ...base, email: ownerEmail(), email_verified: false })).toBeNull();
    expect(extractClaims(base)).toBeNull();
  });
  it("refuses staff, customers and retired roles", () => {
    for (const role of ["studio", "customer", "superadmin", "accountant"]) {
      expect(extractClaims({ role, tenantId: "t", email: ownerEmail(), email_verified: true })).toBeNull();
    }
  });
});
