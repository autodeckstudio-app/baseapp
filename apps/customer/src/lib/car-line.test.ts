import { describe, expect, it } from "vitest";
import { carLine } from "./car-line";

const NOW = Date.parse("2026-12-24T06:00:00Z");
const services = { w: { name: "Foam wash", category: "washing" }, c: { name: "Ceramic coating", category: "ceramic" } };
const done = (id: string, serviceId: string, iso: string) => ({ id, serviceId, status: "DELIVERED", createdAt: iso, sealedAt: iso });

describe("the car's story line", () => {
  it("runs from the last visits, through today, to what comes next", () => {
    const line = carLine({
      services, live: null, now: NOW,
      jobs: [done("3", "w", "2026-11-30T10:00:00Z"), done("1", "c", "2026-08-12T10:00:00Z"), { id: "x", serviceId: "w", status: "CANCELLED", createdAt: "2026-12-01T10:00:00Z" }],
      care: [{ key: "care-0", when: "", title: "Wash", sub: "", soon: true, at: Date.parse("2026-12-20T10:00:00Z") }],
      dates: [{ key: "paper-1", day: "3", month: "Jan", title: "PUC ends", detail: "Creta", at: Date.parse("2027-01-03T00:00:00+05:30"), kind: "paper" }],
    });
    expect(line.map((p) => [p.title, p.when, p.state])).toEqual([["Coating", "12 Aug", "did"], ["Wash", "30 Nov", "did"], ["Today", "24 Dec", "now"], ["Wash", "Due now", "next"], ["PUC", "3 Jan", "next"]]);
  });
  it("says where the car is while it is with us, and stays empty when nothing is known", () => {
    expect(carLine({ jobs: [], services, live: "At the studio", care: [], dates: [], now: NOW })).toEqual([{ key: "now", object: "garage", title: "At the studio", when: "Now", state: "now" }]);
    expect(carLine({ jobs: [], services, live: null, care: [], dates: [], now: NOW })).toEqual([]);
  });
});
