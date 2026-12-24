import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bayAndHours, serviceKind } from "./service-map.js";
import type { Service } from "./types/service.js";

const menu = (JSON.parse(readFileSync(new URL("../../../apps/customer/test/fixtures/service-menu-20261122.json", import.meta.url), "utf8")) as { services: Service[] }).services;
const after = menu.map((s) => ({ ...s, ...(bayAndHours(s) ?? {}) }));

describe("bays and hours (owner, 24 Dec 2026)", () => {
  it("film holds the bay 8 hours and ceramic 6", () => {
    const hours = (kind: string) => [...new Set(after.filter((s) => serviceKind(s) === kind && s.estimatedDurationMinutes > 0).map((s) => s.estimatedDurationMinutes))];
    expect(hours("film")).toEqual([480]);
    expect(hours("sprayed-film")).toEqual([480]);
    expect(hours("ceramic")).toEqual([360]);
  });
  it("only repairs stay in the garage; wash work keeps its own bay and time", () => {
    for (const s of after) if (s.requiredBayType === "general") expect([s.name, serviceKind(s)]).toEqual([s.name, "repair"]);
    for (const s of menu) if (["wash", "inside", "repair"].includes(serviceKind(s))) expect(bayAndHours(s)).toBeNull();
    const detail = after.find((s) => serviceKind(s) === "full-detail");
    expect([detail?.requiredBayType, detail?.estimatedDurationMinutes]).toEqual(["wash", 240]);
  });
  it("a service priced after a look keeps no time, and a second pass changes nothing", () => {
    menu.forEach((s, i) => { if (!s.estimatedDurationMinutes) expect(after[i]?.estimatedDurationMinutes).toBe(0); });
    expect(after.filter((s) => bayAndHours(s))).toEqual([]);
  });
});
