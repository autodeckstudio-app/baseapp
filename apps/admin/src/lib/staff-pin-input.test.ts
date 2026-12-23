import { describe, expect, it } from "vitest";
import { mobileKey, pinOk, showMobile } from "./staff-pin-input";

describe("Team page mobile and PIN input", () => {
  it("reads common ways of writing a mobile", () => {
    for (const v of ["9876543210", "+91 98765 43210", "098765-43210", "919876543210"]) expect(mobileKey(v), v).toBe("9876543210");
    for (const v of ["", "12345", "5876543210", null]) expect(mobileKey(v)).toBeNull();
    expect(showMobile("+919876543210")).toBe("98765 43210");
  });
  it("needs exactly 4 digits for a PIN", () => {
    expect(pinOk("4826")).toBe(true);
    for (const v of ["482", "48261", "48a6"]) expect(pinOk(v)).toBe(false);
  });
});
