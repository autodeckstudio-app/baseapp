import { describe, expect, it } from "vitest";
import { askedWork, priceQuestionsFor, priceRequestText, pricedByRequest } from "./price-request";

const menu = (home: string, family: string, priceMode = "inspection", more: object = {}) =>
  ({ id: "s", name: family, category: home, description: "", priceOnRequest: true, customerMenu: { home, family, priceMode, priceNote: "", priceCondition: "", ...more } }) as never;

describe("who can ask for a price in the app", () => {
  it("opens it for modifications, protection and detailing", () => {
    for (const s of [menu("modifications", "Window tint"), menu("modifications", "Wraps"), menu("paint", "PPF"), menu("detailing", "Leather")]) expect(pricedByRequest(s)).toBe(true);
  });
  it("leaves garage work to the free look, and offline work alone", () => {
    expect(pricedByRequest(menu("garage", "Brakes"))).toBe(false);
    expect(pricedByRequest(menu("modifications", "Wraps", "fixed", { bookingMode: "coordination" }))).toBe(false);
    expect(pricedByRequest(menu("somewhere", "New"))).toBe(false);
  });
  it("is not offered when the service has a price", () => {
    expect(pricedByRequest({ ...(menu("paint", "PPF", "fixed") as object), priceOnRequest: false } as never)).toBe(false);
  });
});

describe("the questions fit the work", () => {
  const keys = (s: never) => priceQuestionsFor(s).pick.map((p) => p.key);
  it("asks each kind of work what decides its price", () => {
    expect(keys(menu("modifications", "Window tint"))).toEqual(["Windows", "Look"]);
    expect(keys(menu("modifications", "Colour PPF"))).toEqual(["Where", "Finish"]);
    expect(keys(menu("modifications", "Wraps"))).toEqual(["Where", "Finish"]);
    expect(keys(menu("paint", "PPF"))).toEqual(["Where", "Paint now"]);
    expect(keys(menu("detailing", "Fabric"))).toEqual([]);
  });
  it("keeps the work's name apart from the answers", () => {
    expect(askedWork("Vinyl Wraps\nWhere: Full car\nFinish: Matte")).toEqual({ work: "Vinyl Wraps", answers: "Where: Full car. Finish: Matte" });
    expect(askedWork("Full body")).toEqual({ work: "Full body", answers: "" });
  });
  it("writes the answers for the office only when every question is answered", () => {
    const q = priceQuestionsFor(menu("modifications", "Wraps"));
    expect(priceRequestText(q, { Where: "Full car" }, "Green")).toBeNull();
    expect(priceRequestText(q, { Where: "Full car", Finish: "Shiny" }, "")).toBeNull();
    expect(priceRequestText(q, { Where: "Full car", Finish: "Matte" }, " Dark green ")).toBe("Where: Full car\nFinish: Matte\nColour: Dark green");
    expect(priceRequestText(q, { Where: "Not sure", Finish: "Not sure" }, "")).toBe("Where: Not sure\nFinish: Not sure");
    expect(priceRequestText(priceQuestionsFor(menu("detailing", "Fabric")), {}, " ")).toBeNull();
  });
});
