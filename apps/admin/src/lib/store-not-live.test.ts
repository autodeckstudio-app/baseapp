import { describe, expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
import { storeNotLive, STORE_NOT_OPEN } from "./store-service";

describe("closed-store wording", () => {
  it("treats a missing Store function as 'not open yet', not an error", () => {
    expect(storeNotLive({ code: "functions/not-found" })).toBe(true);
    expect(storeNotLive({ code: "functions/unimplemented" })).toBe(true);
    expect(storeNotLive({ code: "functions/failed-precondition", message: "The store is not open yet." })).toBe(true);
    expect(STORE_NOT_OPEN).toMatch(/not open yet/);
  });
  it("keeps real failures as errors", () => {
    for (const e of [{ code: "functions/unavailable" }, { code: "functions/failed-precondition", message: "Something else is wrong." }, { code: "functions/internal" }, new Error("x"), null, undefined]) expect(storeNotLive(e)).toBe(false);
  });
});
