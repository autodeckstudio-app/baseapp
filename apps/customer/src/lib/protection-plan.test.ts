import { describe, expect, it } from "vitest";
import { addMonths, eWarrantyCards, kindOf, leftText, protectionMilestones } from "./protection-plan";

const NOW = Date.parse("2026-12-11T06:00:00Z");
const w = (o: Partial<Parameters<typeof eWarrantyCards>[0]["warranties"][number]> = {}) => ({ id: "j1", label: "Garware Plus PPF warranty", serviceName: "Garware Plus PPF", category: "ppf", startDate: "2026-06-11", endDate: "2029-06-11", hasCertificate: false, revokedAt: null, ...o });

describe("protection plan", () => {
  it("names the kind from category or service name", () => {
    expect(kindOf("ceramic")).toBe("Ceramic");
    expect(kindOf("", "Kovalent Graphene Matrix ceramic")).toBe("Ceramic");
    expect(kindOf("ppf")).toBe("PPF");
    expect(kindOf("", "AD Standard Spray-on Protective Film")).toBe("PPS");
  });
  it("adds calendar months and clamps month ends", () => {
    const end = addMonths(Date.parse("2026-01-31T00:00:00+05:30"), 1);
    expect(new Date(end + 5.5 * 3_600_000).toISOString().slice(0, 10)).toBe("2026-02-28");
  });
  it("words time left plainly", () => {
    expect(leftText(-1)).toBe("Ended");
    expect(leftText(45)).toBe("45 days left");
    expect(leftText(900)).toBe("2 yr 5 mo left");
  });
  it("builds a PPF e-warranty card with dates, progress and time left", () => {
    const [c] = eWarrantyCards({ warranties: [w()], declared: [], now: NOW });
    expect(c).toMatchObject({ kind: "PPF", title: "Garware Plus PPF warranty", active: true, source: "autodeck", status: "2 yr 5 mo left" });
    expect(c!.dates).toBe("11 Jun 2026 to 11 Jun 2029");
    expect(c!.progress).toBeGreaterThan(0.15);
    expect(c!.progress).toBeLessThan(0.2);
  });
  it("never invents an end date and hides revoked cover", () => {
    const cards = eWarrantyCards({ warranties: [w({ id: "a", endDate: null }), w({ id: "b", revokedAt: "2026-07-01" })], declared: [], now: NOW });
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ status: "Active", progress: null, dates: "From 11 Jun 2026" });
  });
  it("shows a reported ceramic as a card with its 6-month coat next", () => {
    const declared = [{ id: "p1", kind: "ceramic", brand: "Kovalent", startDate: "2026-03-01", warrantyYears: 3 }];
    const [c] = eWarrantyCards({ warranties: [], declared, now: NOW });
    expect(c).toMatchObject({ kind: "Ceramic", title: "Kovalent Ceramic, 3-year warranty", product: "Reported by you", source: "customer" });
    const m = protectionMilestones({ warranties: [], declared, now: NOW });
    expect(m.map((x) => x.title)).toEqual(["Maintenance coat", "Kovalent Ceramic warranty ends"]);
    expect(new Date(m[0]!.at + 5.5 * 3_600_000).toISOString().slice(0, 10)).toBe("2027-03-01");
  });
  it("lists warranty ends as upcoming and flags them inside 60 days", () => {
    const m = protectionMilestones({ warranties: [w({ endDate: "2027-01-20" })], declared: [], now: NOW });
    expect(m[0]).toMatchObject({ title: "Garware Plus PPF warranty ends", soon: true, pill: "40 days left" });
  });
});
