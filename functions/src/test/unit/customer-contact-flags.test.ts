import { describe, it, expect } from "vitest";
import { contactFlagKinds, isGmail } from "../../lib/customer-contact-flags.js";

const a = { id: "a", tenantId: "t", email: "raj@gmail.com", phone: "+917878609090" };
describe("customer contact flags", () => {
  it("accepts gmail and googlemail only", () => {
    expect(isGmail("x@gmail.com")).toBe(true);
    expect(isGmail("X@GoogleMail.com")).toBe(true);
    expect(isGmail("x@yahoo.com")).toBe(false);
    expect(isGmail("")).toBe(false);
    expect(isGmail(null)).toBe(false);
  });
  it("flags a matching phone or email on another profile", () => {
    expect(contactFlagKinds(a, [{ id: "b", tenantId: "t", email: "other@gmail.com", phone: "+917878609090" }])).toEqual(["customer_duplicate_contact"]);
    expect(contactFlagKinds(a, [{ id: "b", tenantId: "t", email: "RAJ@gmail.com", phone: "" }])).toEqual(["customer_duplicate_contact"]);
  });
  it("does not flag itself or blank phones", () => {
    expect(contactFlagKinds(a, [a])).toEqual([]);
    expect(contactFlagKinds({ ...a, phone: "" }, [{ id: "b", tenantId: "t", email: "z@gmail.com", phone: "" }])).toEqual([]);
  });
  it("flags a profile with no gmail login", () => {
    expect(contactFlagKinds({ id: "c", tenantId: "t", email: "", phone: "" }, [])).toEqual(["customer_no_gmail"]);
  });
});
