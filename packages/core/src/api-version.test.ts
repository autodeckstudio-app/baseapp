import { describe, expect, it } from "vitest";
import { API_VERSION, MIN_CLIENT_API_VERSION, backendFeatureOff, clientMustUpdate } from "./api-version.js";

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

describe("backendFeatureOff", () => {
  it("is true only when the backend clearly says the switch is off", () => {
    expect(backendFeatureOff({ apiVersion: 1, minClientApiVersion: 1, features: { store: false, staffDocuments: true } }, "store")).toBe(true);
    expect(backendFeatureOff({ apiVersion: 1, minClientApiVersion: 1, features: { store: false, staffDocuments: true } }, "staffDocuments")).toBe(false);
  });
  it("treats an older backend, no answer or a strange answer as unknown (call as before)", () => {
    expect(backendFeatureOff({ apiVersion: 1, minClientApiVersion: 1 }, "store")).toBe(false);
    expect(backendFeatureOff(null, "store")).toBe(false);
    expect(backendFeatureOff({ features: { store: "false" } }, "store")).toBe(false);
  });
});
