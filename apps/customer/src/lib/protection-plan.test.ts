import { describe, expect, it } from "vitest";
import { addMonths, eWarrantyCards, kindOf, leftText, newWarrantyCard, protectionMilestones, type WarrantyInput } from "./protection-plan";

const NOW = Date.parse("2026-12-11T06:00:00Z");
const w = (o: Partial<WarrantyInput> = {}) => ({ id: "j1", warrantyLabel: "3 years", serviceName: "Garware Plus PPF", serviceId: "s", category: "ppf", startDate: "2026-06-11", endDate: "2029-06-11", productBatchNumber: null, sealedAt: "2026-06-11T06:00:00Z", revokedAt: null, ...o }) as WarrantyInput;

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
    expect([leftText(900), leftText(1095), leftText(365)]).toEqual(["2 yr 5 mo left", "3 yr left", "1 yr left"]);
  });
  it("builds a PPF e-warranty card with dates, progress and time left", () => {
    const [c] = eWarrantyCards({ warranties: [w()], declared: [], now: NOW });
    expect(c).toMatchObject({ type: "Paint protection film", product: "Garware Plus PPF", covered: "3 years", active: true, source: "autodeck", status: "2 yr 6 mo left" });
    expect(c!.dates).toBe("11 Jun 2026 to 11 Jun 2029");
    expect(c!.left).toBeGreaterThan(0.8);
    expect(c!.left).toBeLessThan(0.85);
  });
  it("never invents an end date and hides revoked cover", () => {
    const cards = eWarrantyCards({ warranties: [w({ id: "a", endDate: null }), w({ id: "b", revokedAt: "2026-07-01" })], declared: [], now: NOW });
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ status: "", left: null, dates: "From 11 Jun 2026" });
  });
  it("shows a reported ceramic as a card with its 6-month coat next", () => {
    const declared = [{ id: "p1", kind: "ceramic", brand: "Kovalent", startDate: "2026-03-01", warrantyYears: 3 }];
    const [c] = eWarrantyCards({ warranties: [], declared, now: NOW });
    expect(c).toMatchObject({ type: "Ceramic coating", product: "Kovalent", covered: "3 years", detail: "As you told us", source: "customer" });
    const m = protectionMilestones({ warranties: [], declared, now: NOW });
    expect(m.map((x) => x.title)).toEqual(["Maintenance coat", "Kovalent Ceramic warranty ends"]);
    expect(new Date(m[0]!.at + 5.5 * 3_600_000).toISOString().slice(0, 10)).toBe("2027-03-01");
  });
  it("lists warranty ends as upcoming and flags them inside 60 days", () => {
    const m = protectionMilestones({ warranties: [w({ endDate: "2027-01-20" })], declared: [], now: NOW });
    expect(m[0]).toMatchObject({ title: "Garware Plus PPF warranty ends", soon: true, pill: "40 days left" });
  });
  it("says what was fitted at once, and that the years are coming when Office has not picked them", () => {
    const fitted = { lineId: "booked-0", kind: "ceramic", area: "full_body", serviceName: "Koch Chemie Cb0.01", endDate: null, term: null } as const;
    const read = (o: object) => { const c = eWarrantyCards({ warranties: [w({ ...fitted, ...o })], declared: [], now: NOW })[0]!; return [c.type, c.product, c.detail, c.covered]; };
    expect(read({})).toEqual(["Ceramic coating", "Koch Chemie Cb0.01", "Full car", "Years being added"]);
    // Office said it has no years: nothing more is promised.
    expect(read({ termAt: "2026-06-12T06:00:00Z" })[3]).toBe("");
    expect(read({ term: { value: null, unit: "lifetime", by: "studio" }, warrantyLabel: "Lifetime" })[3]).toBe("Lifetime");
  });
  it("Home says a card is new for two weeks", () => {
    const at = Date.parse("2026-06-20T06:00:00Z");
    expect([newWarrantyCard([w()], at)?.id, newWarrantyCard([w()], NOW), newWarrantyCard([w({ revokedAt: "2026-06-12" })], at)]).toEqual(["j1", null, null]);
  });
});
