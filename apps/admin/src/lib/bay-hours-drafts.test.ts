import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { Service } from "@autodeck/core";
import { bayHoursDrafts } from "./bay-hours-drafts";
import { checkPreparedCatalogue } from "./prepared-catalogue";

const at = "2026-12-24T10:00:00.000Z";
const menu = (JSON.parse(readFileSync("../customer/test/fixtures/service-menu-20261122.json", "utf8")) as { services: Service[] }).services.map((s) => ({ ...s, updatedAt: at }));

it("prepares drafts that change only the bay and the hours, never a price", () => {
  const { drafts } = bayHoursDrafts(menu);
  expect(drafts.length).toBeGreaterThan(30);
  expect(checkPreparedCatalogue({ drafts }, menu, []).inputs).toHaveLength(drafts.length);
  for (const d of drafts) {
    const s = menu.find((x) => x.id === d.serviceId)!;
    expect(d.payload.basePrice).toBe(s.basePrice);
    expect(d.payload.vehicleCategoryPricing).toEqual(s.vehicleCategoryPricing);
    const detail = s.id === "svc-wash-detail-spa";
    expect(d.payload.requiredBayType).toBe(detail ? "wash" : "protection");
    if (detail) expect(d.payload.estimatedDurationMinutes).toBe(240);
  }
});
it("has nothing to do once published, and leaves services taken off the menu alone", () => {
  const done = menu.map((s) => { const d = bayHoursDrafts([s]).drafts[0]; return d ? { ...s, requiredBayType: d.payload.requiredBayType, estimatedDurationMinutes: d.payload.estimatedDurationMinutes } : s; });
  expect(bayHoursDrafts(done).drafts).toEqual([]);
  expect(bayHoursDrafts(menu.map((s) => ({ ...s, active: false }))).drafts).toEqual([]);
});
