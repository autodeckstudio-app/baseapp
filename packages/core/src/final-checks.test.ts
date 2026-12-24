import { describe, expect, it } from "vitest";
import { finalChecksFor, finalChecksForServices, finalChecksProgress, customerFinalChecks, ALWAYS_FINAL_CHECKS } from "./final-checks.js";

const labels = (n: string, category: string) => finalChecksFor({ name: n, category }).map((x) => x.label);

describe("final checks per service", () => {
  it("always ends with photos and customer's things", () => {
    const cases: Array<{ name: string; category: string }> = [{ name: "Regular Wash", category: "washing" }, { name: "Ceramic Pro", category: "ceramic" }, { name: "Oil and Filter Service", category: "garage" }, { name: "Window tint", category: "tinting" }];
    for (const svc of cases) {
      const l = finalChecksFor(svc);
      expect(l.slice(-2)).toEqual([...ALWAYS_FINAL_CHECKS]);
    }
  });
  it("premium wash adds to regular wash", () => {
    expect(labels("Premium Wash", "washing").length).toBeGreaterThan(labels("Regular Wash", "washing").length);
    expect(labels("Premium Wash", "washing")).toContain("Tyre dressing applied");
    expect(labels("Regular Wash", "washing")).not.toContain("Tyre dressing applied");
  });
  it("a PPF or garage job is never asked if the car is washed", () => {
    expect(labels("Full body PPF", "ppf").join()).not.toMatch(/washed and dried/);
    expect(labels("Battery check", "garage").join()).toMatch(/voltage/);
    expect(labels("AC Service", "garage").join()).toMatch(/Cooling/);
  });
  it("the washes that include the dashboard polish ask for it, and a vacuum never asks for a wash", () => {
    for (const n of ["Wash & Wax", "Wash & Seal", "Vacuum & Polish"]) expect(labels(n, "washing"), n).toContain("Dashboard and doors polished");
    expect(labels("Regular Wash", "washing")).not.toContain("Dashboard and doors polished");
    expect(labels("Vacuum & Polish", "washing")).not.toContain("Car is washed and dried");
  });
  it("pickup has no checks and ids are unique", () => {
    expect(finalChecksFor({ name: "Pickup and drop", category: "pickup" })).toEqual([]);
    const ids = finalChecksFor({ name: "Full body PPF", category: "ppf" }).map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("several services union their checks once", () => {
    const l = finalChecksForServices([{ name: "Regular Wash", category: "washing" }, { name: "Ceramic Pro", category: "ceramic" }]);
    const ids = l.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("wash_exterior");
    expect(ids).toContain("cer_polished");
  });
  it("progress counts partial ticks and customer view hides who", () => {
    const list = finalChecksFor({ name: "Regular Wash", category: "washing" });
    const ticks = { wash_exterior: { at: "2026-12-05T10:00:00.000Z", by: "u1", byName: "Raj" } };
    const p = finalChecksProgress(list, ticks);
    expect(p.done).toBe(1);
    expect(p.missing.length).toBe(list.length - 1);
    expect(customerFinalChecks(ticks)).toEqual({ wash_exterior: { at: "2026-12-05T10:00:00.000Z", by: "", byName: "" } });
  });
});
