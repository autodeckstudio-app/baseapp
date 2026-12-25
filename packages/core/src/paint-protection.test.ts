import { describe, expect, it } from "vitest";
import { buildCarReport } from "./car-report.js";
import { workParts } from "./job-card.js";
import { PAINT_PROTECTION, PROTECTION_ASKS, PROTECTION_LEVELS, isPaintProtection, levelOfRecord, levelOfService } from "./paint-protection.js";
import { targetableRecords } from "./protection-declaration.js";
import { SERVICE_HOMES } from "./service-homes.js";
import type { MapService } from "./service-map.js";

const make = (name: string, category: MapService["category"], family: string) => ({ id: name, name, category, description: "", basePrice: 100, customerMenu: { home: "paint", family, priceMode: "fixed", priceNote: "", priceCondition: "" } }) as unknown as MapService;
const four = { ceramic: make("Kovalent Prolong", "ceramic", "Ceramic"), ppc: make("Keramic PPC", "ceramic", "Ceramic"), pps: make("Standard PPS", "ppf", "PPS"), ppf: make("NAR M1", "ppf", "PPF") };

describe("the four paint protections", () => {
  it("keep one order everywhere: ceramic, PPC, PPS, PPF", () => {
    expect(PROTECTION_LEVELS.map((l) => l.name)).toEqual(["Ceramic", "PPC", "PPS", "PPF"]);
    expect(SERVICE_HOMES[0]?.services).toEqual(PROTECTION_LEVELS.map((l) => l.name));
    for (const l of PROTECTION_LEVELS) expect(l.says).toHaveLength(PROTECTION_ASKS.length);
  });
  it("find the level of every service, and none for other work", () => {
    for (const key of PAINT_PROTECTION) expect(levelOfService(four[key])?.key).toBe(key);
    expect(levelOfService(make("Glass coating", "coating", "Glass"))).toBeNull();
    expect(levelOfService(make("GSWF Colour PPF", "ppf", "Colour PPF"))).toBeNull();
  });
  it("write the right kind on the car's record when the work is done", () => {
    for (const key of PAINT_PROTECTION) expect(workParts({ serviceId: "s", lines: [{ serviceId: "s", name: four[key].name }] }, () => four[key])[0]?.fits?.kind).toBe(key);
  });
  it("read older records, kept as film or ceramic, by their product name", () => {
    expect(levelOfRecord({ kind: "ceramic", provider: "Keramic PPC" })?.key).toBe("ppc");
    expect(levelOfRecord({ kind: "ppf", provider: "Standard PPS" })?.key).toBe("pps");
    expect(levelOfRecord({ kind: "ppf", provider: null })?.key).toBe("ppf");
    expect([levelOfRecord({ kind: "insurance" }), isPaintProtection("rc")]).toEqual([null, false]);
    expect(targetableRecords(PAINT_PROTECTION.map((kind) => ({ id: kind, kind })) as never)).toHaveLength(4);
  });
  it("name all four on the shared car report", () => {
    const report = buildCarReport({ vehicle: { make: "Kia", model: "Seltos", year: 2024, registrationNumber: null }, jobs: [], invoices: [], showPrices: false, now: new Date("2026-12-25T00:00:00Z"), protections: PAINT_PROTECTION.map((kind) => ({ kind, status: "verified", source: "autodeck", expiryDate: "2030-01-01" })) as never });
    expect(report.cover.map((c) => c.label).sort()).toEqual(PROTECTION_LEVELS.map((l) => l.long).sort());
  });
  it("only film is said to take the hit from stones", () => expect(PROTECTION_LEVELS.filter((l) => l.says[0] === "Takes the hit").map((l) => l.key)).toEqual(["ppf"]));
});
