import { describe, expect, it } from "vitest";
import { jobInScope, scopeBayTypes } from "./team-scope";

const bays = { w1: "wash", p1: "protection", g1: "general" };
const services = { wash: "wash", ppf: "protection", brakes: "general" };

describe("team floor", () => {
  it("studio staff see wash and protection, garage staff see garage, both or no team see everything", () => {
    expect(scopeBayTypes({ team: "studio" }, false)).toEqual(["wash", "protection"]);
    expect(scopeBayTypes({ team: "garage" }, false)).toEqual(["general"]);
    expect(scopeBayTypes({ team: "both" }, false)).toBeNull();
    expect(scopeBayTypes({}, false)).toBeNull();
    expect(scopeBayTypes({ team: "garage" }, true)).toBeNull();
    expect(scopeBayTypes({ work: "washer", team: "studio" }, false)).toEqual(["wash"]);
  });
  it("a job goes by its bay, a waiting car by its service, and an unknown one is never hidden", () => {
    const garage = scopeBayTypes({ team: "garage" }, false);
    expect(jobInScope({ bayId: "g1", serviceId: "wash" }, garage, bays, services)).toBe(true);
    expect(jobInScope({ bayId: "p1", serviceId: "ppf" }, garage, bays, services)).toBe(false);
    expect(jobInScope({ bayId: null, serviceId: "brakes" }, garage, bays, services)).toBe(true);
    expect(jobInScope({ bayId: null, serviceId: "ppf" }, garage, bays, services)).toBe(false);
    expect(jobInScope({ bayId: "gone", serviceId: "unknown" }, garage, bays, services)).toBe(true);
    expect(jobInScope({ bayId: "p1", serviceId: "ppf" }, null, bays, services)).toBe(true);
  });
});
