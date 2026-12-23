import { expect, it } from "vitest";
import type { Service } from "@autodeck/core";
import { careTipsFor, nextStepFor } from "./after-visit";

const service = (s: Partial<Service>) => ({ id: "s", name: "Ceramic coating", category: "ceramic", active: true, ...s }) as Service;
it("uses the studio's own tips first", () => {
  expect(careTipsFor(service({ careTips: ["No wash for 7 days", " "] }))).toEqual(["No wash for 7 days"]);
});
it("says when the work is next due, and nothing for work without a cycle", () => {
  const done = Date.parse("2026-12-20T10:00:00Z");
  expect(nextStepFor(service({}), done)).toBe("Maintenance coat around June 2027");
  expect(nextStepFor(service({ category: "garage", name: "Dashcam fitting" }), done)).toBeNull();
});
