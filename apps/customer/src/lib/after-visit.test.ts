import { expect, it } from "vitest";
import type { Service } from "@autodeck/core";
import { carWaits, careTipsFor, nextStepFor, openWaits, visitTips } from "./after-visit";

const service = (s: Partial<Service>) => ({ id: "s", name: "Ceramic coating", category: "ceramic", active: true, ...s }) as Service;
it("uses the studio's own tips first", () => {
  expect(careTipsFor(service({ careTips: ["No wash for 7 days", " "] }))).toEqual(["No wash for 7 days"]);
});
it("says when the work is next due, and nothing for work without a cycle", () => {
  const done = Date.parse("2026-12-20T10:00:00Z");
  expect(nextStepFor(service({}), done)).toBe("Maintenance coat around June 2027");
  expect(nextStepFor(service({ category: "garage", name: "Dashcam fitting" }), done)).toBeNull();
});
it("counts the wait in India days and drops it on the last one", () => {
  const done = Date.parse("2026-12-20T19:00:00Z"); // 21 Dec, 00:30 in India
  expect(openWaits([service({})], done, done)[0]?.title).toBe("No wash until Mon 28 Dec");
  expect(openWaits([service({})], done, Date.parse("2026-12-27T18:00:00Z"))).toHaveLength(1);
  expect(openWaits([service({})], done, Date.parse("2026-12-27T18:31:00Z"))).toHaveLength(0);
});
it("takes tips from each service in turn, each once", () => {
  const wash = service({ id: "w", name: "Regular Wash", category: "washing", careTips: ["A", "B"] }), oil = service({ id: "o", name: "Oil", category: "garage", careTips: ["C", "A"] });
  expect(visitTips([wash, oil])).toEqual(["A", "C", "B"]);
});
it("a car with two finished jobs shows the later wait only", () => {
  const now = Date.parse("2026-12-24T10:00:00Z");
  expect(carWaits([{ services: [service({})], doneAt: "2026-12-20T10:00:00Z" }, { services: [service({})], doneAt: "2026-12-23T10:00:00Z" }, { services: [service({})], doneAt: null }], now).map((w) => w.title)).toEqual(["No wash until Wed 30 Dec"]);
});
