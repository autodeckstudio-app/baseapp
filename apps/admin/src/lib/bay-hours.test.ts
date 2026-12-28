import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { Service } from "@autodeck/core";
import { bayHoursChanges } from "./bay-hours";

const at = "2026-12-24T10:00:00.000Z";
const menu = (JSON.parse(readFileSync("../customer/test/fixtures/service-menu-20261122.json", "utf8")) as { services: Service[] }).services.map((s) => ({ ...s, updatedAt: at }));

it("changes only the bay and the hours, never a price", () => {
  const changes = bayHoursChanges(menu);
  expect(changes.length).toBeGreaterThan(30);
  for (const d of changes) {
    const s = menu.find((x) => x.id === d.serviceId)!;
    expect(d.expectedUpdatedAt).toBe(at);
    expect(d.payload.basePrice).toBe(s.basePrice);
    expect(d.payload.vehicleCategoryPricing).toEqual(s.vehicleCategoryPricing);
    const detail = s.id === "svc-wash-detail-spa";
    expect(d.payload.requiredBayType).toBe(detail ? "wash" : "protection");
    if (detail) expect(d.payload.estimatedDurationMinutes).toBe(240);
  }
});
it("has nothing to do once saved, and leaves services taken off the menu alone", () => {
  const done = menu.map((s) => { const d = bayHoursChanges([s])[0]; return d ? { ...s, requiredBayType: d.payload.requiredBayType, estimatedDurationMinutes: d.payload.estimatedDurationMinutes } : s; });
  expect(bayHoursChanges(done)).toEqual([]);
  expect(bayHoursChanges(menu.map((s) => ({ ...s, active: false })))).toEqual([]);
});
