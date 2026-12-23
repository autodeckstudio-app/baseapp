import { describe, expect, it } from "vitest";
import { pinSignInProblem, readMobile } from "./pin-sign-in";

describe("studio PIN sign-in helpers", () => {
  it("reads the mobile number however it is typed", () => {
    for (const v of ["9876543210", "+91 98765 43210", "098765-43210"]) expect(readMobile(v)).toBe("9876543210");
    for (const v of ["", "98765", "1234567890"]) expect(readMobile(v)).toBeNull();
  });
  it("shows the server's words for a wrong or locked PIN, and a plain line for network trouble", () => {
    expect(pinSignInProblem({ code: "functions/permission-denied", message: "Wrong mobile number or PIN." })).toBe("Wrong mobile number or PIN.");
    expect(pinSignInProblem({ code: "functions/resource-exhausted", message: "Too many wrong PINs." })).toBe("Too many wrong PINs.");
    expect(pinSignInProblem({ code: "functions/internal", message: "INTERNAL" })).toMatch(/internet/);
    expect(pinSignInProblem(undefined)).toMatch(/internet/);
  });
});
