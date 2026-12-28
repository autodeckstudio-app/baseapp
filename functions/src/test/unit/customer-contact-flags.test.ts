import { describe, it, expect } from "vitest";
import { isGmail } from "../../lib/customer-contact-flags.js";

describe("customer contact flags", () => {
  it("accepts gmail and googlemail only", () => {
    expect(isGmail("x@gmail.com")).toBe(true);
    expect(isGmail("X@GoogleMail.com")).toBe(true);
    expect(isGmail("x@yahoo.com")).toBe(false);
    expect(isGmail("")).toBe(false);
    expect(isGmail(null)).toBe(false);
  });
});
