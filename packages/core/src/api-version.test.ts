import { describe, expect, it } from "vitest";
import { API_VERSION, MIN_CLIENT_API_VERSION, clientMustUpdate } from "./api-version.js";

describe("clientMustUpdate", () => {
  it("an app at or above the minimum keeps working", () => {
    expect(clientMustUpdate({ apiVersion: 3, minClientApiVersion: 2 }, 2)).toBe(false);
    expect(clientMustUpdate({ apiVersion: 3, minClientApiVersion: 2 }, 3)).toBe(false);
  });
  it("an older app is told to update", () => {
    expect(clientMustUpdate({ apiVersion: 3, minClientApiVersion: 2 }, 1)).toBe(true);
  });
  it("an unclear answer never blocks the app", () => {
    for (const bad of [null, undefined, "x", {}, { minClientApiVersion: "2" }, { minClientApiVersion: 1.5 }]) expect(clientMustUpdate(bad, 1)).toBe(false);
  });
  it("the backend never requires a newer app than it ships with", () => {
    expect(MIN_CLIENT_API_VERSION).toBeLessThanOrEqual(API_VERSION);
  });
});
