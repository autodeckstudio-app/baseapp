import { describe, expect, it } from "vitest";
import { bookLabel, careRings, HEADLINE_MAX, homeHeadline } from "./home-care";

const now = Date.parse("2026-12-16T12:00:00Z");
const day = 86_400_000;
const services = {
  w: { id: "w", name: "Regular wash", category: "washing" },
  c: { id: "c", name: "Ceramic coating", category: "ceramic" },
  i: { id: "i", name: "Inspection", category: "inspection" },
};
const job = (serviceId: string, daysAgo: number, status = "DELIVERED") => ({ serviceId, status, createdAt: new Date(now - daysAgo * day).toISOString(), sealedAt: new Date(now - daysAgo * day).toISOString() });

describe("careRings", () => {
  it("shows empty rings when the car has no history", () => {
    const r = careRings([], services, [], now);
    expect(r.map((x) => x.detail)).toEqual(["No wash yet", "Paint not protected", "No check-up yet"]);
    expect(r.every((x) => x.value === null)).toBe(true);
  });
  it("uses delivered visits only, and the latest of each", () => {
    const r = careRings([job("w", 40), job("w", 24), job("w", 1, "IN_PROGRESS"), job("i", 150)], services, [], now);
    expect(r[0]!.detail).toBe("Washed 24 days ago");
    expect(r[0]!.value).toBeCloseTo(0.2);
    expect(r[2]!.detail).toBe("Check-up in 1 month");
  });
  it("counts a live warranty or a coating as protected, not a revoked or ended one", () => {
    expect(careRings([], services, [{ endDate: null, revokedAt: "x" }, { endDate: "2026-01-01", revokedAt: null }], now)[1]!.detail).toBe("Paint not protected");
    expect(careRings([], services, [{ endDate: "2027-12-01", revokedAt: null }], now)[1]!.detail).toBe("Paint protected");
    expect(careRings([job("c", 300)], services, [], now)[1]!.value).toBe(1);
  });
  it("says a check-up is due once six months pass", () => {
    expect(careRings([job("i", 200)], services, [], now)[2]!).toMatchObject({ detail: "Check-up due", value: 0 });
  });
});

describe("homeHeadline", () => {
  const say = (eventKicker: string | null, needTitle: string | null = null, model: string | null = "Creta") => homeHeadline({ model, eventKicker, needTitle });
  it("puts a live event first", () => {
    expect(say("Live now", "Wash due")).toBe("Your car is with us");
    expect(say("Needs your OK")).toBe("We need your OK");
    expect(say("Still to pay", "Wash due")).toBe("One visit to pay");
  });
  it("then what the car is due for", () => {
    expect(say(null, "Wash due")).toBe("Time for a wash");
    expect(say(null, "Interior deep cleaning due")).toBe("Care is due");
    expect(say(null)).toBe("In good hands");
    expect(say(null, null, null)).toBe("Add your car");
  });
  it("always fits one line, however long the car's name is", () => {
    for (const kicker of ["Needs your OK", "Payment due", "Still to pay", "Live now", "Next visit", null])
      for (const need of [null, "Wash due", "Inspection due", "Ceramic coating due"])
        for (const model of [null, "Grand Vitara Strong Hybrid"]) {
          const line = say(kicker, need, model);
          expect(line.length, line).toBeLessThanOrEqual(HEADLINE_MAX);
          expect(line).not.toMatch(/\.$/);
        }
  });
});

describe("bookLabel", () => {
  it("joins the service and price", () => {
    expect(bookLabel("Regular wash", "washing", "₹900")).toBe("Book a wash · ₹900");
    expect(bookLabel("Ceramic coating", "ceramic", "From ₹15,000")).toBe("Book Ceramic coating · from ₹15,000");
    expect(bookLabel("PPF", "ppf", "Quote on request")).toBe("Book PPF");
  });
});
