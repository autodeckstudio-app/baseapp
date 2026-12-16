import { describe, it, expect } from "vitest";
import { rupeesInput, storeStepAction, variantIdFrom } from "./store-admin";

describe("store admin helpers", () => {
  it("turns typed rupees into paise, zero only when allowed", () => {
    expect(rupeesInput("899")).toBe(89900);
    expect(rupeesInput("₹1,250.5")).toBe(125050);
    expect(rupeesInput("0")).toBeNull();
    expect(rupeesInput("0", true)).toBe(0);
    expect(rupeesInput("abc")).toBeNull();
  });
  it("makes unique ids from labels", () => {
    expect(variantIdFrom("Vent clip", [])).toBe("vent-clip");
    expect(variantIdFrom("Vent clip", ["vent-clip"])).toBe("vent-clip-2");
    expect(variantIdFrom("!!!", [])).toBe("option");
  });
  it("names each step for the person at the counter", () => {
    expect(storeStepAction("completed", "deliver")).toBe("Mark delivered");
    expect(storeStepAction("completed", "collect")).toBe("Mark collected");
  });
});
