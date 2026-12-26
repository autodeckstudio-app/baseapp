import { describe, expect, it } from "vitest";
import type { ServiceJob } from "@autodeck/core";
import { arrivalsToday, floorBays, floorHeadline, withCars } from "./office-today";

const now = Date.parse("2026-12-24T06:00:00Z");
const job = (id: string, status: string, over: object = {}) => ({ id, status, bayId: "", scheduledDate: "2026-12-24", scheduledAt: "2026-12-24T04:30:00Z", estimatedEndAt: "2026-12-24T06:40:00Z", createdAt: "2026-12-24T04:00:00Z", statusHistory: [], vehicleSnapshot: { make: "Tata", model: "Nexon", color: "Red" }, lines: [{ name: "Regular Wash" }], ...over }) as unknown as ServiceJob;
const bays = [{ id: "w1", name: "Wash 1", bayType: "wash" }, { id: "p1", name: "Bay 3", bayType: "protection" }, { id: "g1", name: "Bay 6", bayType: "general" }, { id: "old", name: "Closed", bayType: "wash", active: false }];

describe("Office Today bays", () => {
  it("groups bays by kind, puts each car in its bay and says what the Team app says", () => {
    const f = floorBays([job("a", "IN_PROGRESS", { bayId: "w1" }), job("b", "IN_PROGRESS", { bayId: "g1", estimatedEndAt: "2026-12-24T05:40:00Z" })], bays, {}, now);
    expect(f.groups.map((g) => [g.label, g.spots.map((s) => s.car?.note ?? "Free")])).toEqual([["Wash", ["40 min left"]], ["Protection", ["Free"]], ["Garage", ["20 min late"]]]);
    expect([f.late, f.here]).toEqual([1, 2]);
  });
  it("never hides a car: no bay, a closed bay, or two cars recorded in one bay", () => {
    const f = floorBays([job("a", "STANDBY"), job("b", "IN_PROGRESS", { bayId: "w1" }), job("c", "VEHICLE_RECEIVED", { bayId: "w1" }), job("d", "IN_PROGRESS", { bayId: "old" })], bays, {}, now);
    expect(f.groups[0]?.label).toBe("Not in a bay");
    expect(f.groups[0]?.spots.map((s) => s.car?.id)).toEqual(["a", "c"]);
    expect(f.groups[1]?.spots.map((s) => s.car?.id)).toEqual(["b", "d"]);
  });
  it("a car in for three services is one car, in the bay where it stands", () => {
    const f = floorBays([job("a", "IN_PROGRESS", { bayId: "w1", visitId: "v" }), job("b", "STANDBY", { visitId: "v" }), job("c", "STANDBY", { visitId: "v" })], bays, {}, now);
    expect([f.here, f.groups.map((g) => g.label), f.groups[0]?.spots[0]?.car?.id]).toEqual([1, ["Wash", "Protection", "Garage"], "a"]);
  });
  it("a car that dries outside leaves its bay to the next one and is still on the page", () => {
    const f = floorBays([job("dry", "IN_PROGRESS", { bayId: "p1", bayReleasedAt: "2026-12-24T05:00:00Z", bayReleasedBy: "u", stay: { days: 2, until: "2026-12-26" } }), job("next", "IN_PROGRESS", { bayId: "p1" })], bays, {}, now);
    expect(f.groups.find((g) => g.key === "protection")?.spots.map((s) => s.car?.id)).toEqual(["next"]);
    expect(f.groups.at(-1)).toMatchObject({ key: "outside", label: "Outside", spots: [{ car: { id: "dry", note: "Goes home Sat 26 Dec", late: false } }] });
    expect([f.late, f.here]).toEqual([0, 2]);
  });
  it("a price that is not agreed shows instead of a time", () => {
    const f = floorBays([job("a", "VEHICLE_RECEIVED", { bayId: "g1", bookingId: "k" })], bays, { k: "quoted" }, now);
    expect(f.groups.find((g) => g.key === "garage")?.spots[0]?.car?.note).toBe("Price sent");
  });
  it("leaves out cars that have gone or have not come", () => {
    expect(floorBays([job("a", "DELIVERED"), job("b", "PENDING_VEHICLE"), job("c", "CANCELLED")], bays, {}, now).here).toBe(0);
  });
});
it("the headline is one short line", () => {
  expect([floorHeadline(1, 4), floorHeadline(2, 4), floorHeadline(0, 1), floorHeadline(0, 0)]).toEqual(["1 car late", "2 cars late", "1 car here", "No cars yet"]);
});
it("cars still to come are in time order, today only", () => {
  const rows = arrivalsToday([job("late", "PENDING_VEHICLE", { scheduledAt: "2026-12-24T08:30:00Z" }), job("early", "PENDING_VEHICLE"), job("tomorrow", "PENDING_VEHICLE", { scheduledDate: "2026-12-25" }), job("here", "IN_PROGRESS")], "2026-12-24", now);
  const busy = arrivalsToday([job("in", "IN_PROGRESS", { bayId: "w1", estimatedEndAt: "2026-12-24T09:00:00Z" }), job("next", "PENDING_VEHICLE", { bayId: "w1", scheduledAt: "2026-12-24T08:30:00Z", estimatedEndAt: "2026-12-24T10:00:00Z" })], "2026-12-24", now);
  expect(busy.map((r) => r.late)).toEqual([true]);
  expect(rows.some((r) => r.late)).toBe(false);
  expect(rows.map((r) => [r.key, r.car, r.work, r.when])).toEqual([["early", "Tata Nexon", "Regular Wash", "10:00"], ["late", "Tata Nexon", "Regular Wash", "2:00"]]);
});
it("reads the car a job points at, and falls back to the work when the car cannot be read", () => {
  const bare = { vehicleSnapshot: undefined, vehicleId: "v1", bayId: "w1" };
  const car = { registrationNumber: "GJ01AB1234", make: "Kia", model: "Seltos", year: null, color: "White", photoUrl: null };
  const name = (cars: Record<string, typeof car | null>) => floorBays(withCars([job("a", "IN_PROGRESS", bare)], cars), bays, {}, now).groups[0]?.spots[0]?.car?.name;
  expect(name({ v1: car })).toBe("Seltos");
  expect(name({ v1: null })).toBe("Regular Wash");
});
