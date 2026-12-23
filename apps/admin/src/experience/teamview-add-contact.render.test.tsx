import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Staff sign in with mobile number and a 4-digit PIN (ADR-014). The Add form
// collects name, mobile and PIN; mobile is required, so the PIN has an account to belong to.
describe("Team add form collects name, mobile and PIN", () => {
  const src = readFileSync(`${__dirname}/TeamView.tsx`, "utf8");
  it("has a required mobile input and passes the normalised mobile through onAdd", () => {
    expect(src).toContain('type="tel"');
    expect(src).toContain("mobileKey(phone) !== null");
    expect(src).toContain("p.onAdd({ name: name.trim(), phone: key, team, pin })");
  });
  it("takes a 4-digit PIN and no Google account", () => {
    expect(src).toContain('maxLength={4}');
    expect(src).not.toContain('type="email"');
  });
  it("the staff Aadhaar review is gone (owner decision, 2 Nov)", () => {
    expect(src).not.toContain("requiredDocument");
    expect(src).not.toContain("StaffDocumentReview");
  });
});
