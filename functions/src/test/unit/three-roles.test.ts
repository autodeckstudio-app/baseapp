import { describe, expect, it } from "vitest";
import { roleRefusal } from "../../middleware/auth.js";
import { ownerEmail } from "../../lib/roleResolver.js";

// Three roles only: admin (the owner's verified email), studio (staff), customer.
describe("roleRefusal", () => {
  const owner = { role: "admin", tenantId: "t", email: ownerEmail(), email_verified: true };
  it("allows the three roles", () => {
    expect(roleRefusal({ role: "customer" }, true)).toBeNull();
    expect(roleRefusal({ role: "studio" }, true)).toBeNull();
    expect(roleRefusal(owner, true)).toBeNull();
  });
  it("refuses the retired roles everywhere", () => {
    for (const role of ["superadmin", "accountant", "manager", undefined]) {
      expect(roleRefusal({ role }, false)).toMatch(/sign in again/);
      expect(roleRefusal({ role }, true)).toMatch(/sign in again/);
    }
  });
  it("on the live project, admin needs the owner's verified email", () => {
    expect(roleRefusal({ ...owner, email: "someone@example.com" }, true)).toMatch(/owner account only/);
    expect(roleRefusal({ ...owner, email_verified: false }, true)).toMatch(/owner account only/);
    expect(roleRefusal({ role: "admin" }, true)).toMatch(/owner account only/);
    expect(roleRefusal({ ...owner, email: ownerEmail().toUpperCase() }, true)).toBeNull();
  });
  it("test projects keep their fixture admins", () => {
    expect(roleRefusal({ role: "admin" }, false)).toBeNull();
  });
});
