import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { goesWith, inWorkOrder, serviceKind, servicePlace, visitAfterCare, visitQuestions } from "./service-map";
import { addToVisit } from "./service-choice";
import { visitClash } from "./service-bundles";
import type { Service } from "./types/service";

const menu = (JSON.parse(readFileSync(resolve(__dirname, "../../../apps/customer/test/fixtures/service-menu-20261122.json"), "utf8")) as { services: Service[] }).services;
const s = (name: string) => { const x = menu.find((r) => r.name === name); if (!x) throw new Error(name); return x; };
const names = (l: readonly Service[]) => l.map((x) => x.name);
const clash = (...n: string[]) => visitClash(n.map(s));
const add = (chosen: string[], next: string) => addToVisit(chosen.map(s), s(next), menu);

describe("every service has a place on the car", () => {
  it("all 74 real services are placed, none falls through", () => {
    expect(menu).toHaveLength(74);
    expect(menu.filter((x) => serviceKind(x) === "other").map((x) => x.name)).toEqual([]);
  });
  it("sprayed film sits with film, tint with the windows", () => {
    expect(servicePlace(s("Standard PPS"))).toBe("skin");
    expect(serviceKind(s("NAR Colour PPF"))).toBe("colour-film");
    expect(servicePlace(s("3M Crystalline"))).toBe("tint");
  });
});

describe("one choice per place", () => {
  it.each([
    ["NAR M1", "NAR Colour PPF"], ["Standard PPS", "GSWF Colour PPF"], ["NAR M1", "Vinyl Wraps"], ["Standard PPS", "NAR M1"], ["NAR Colour PPF", "GSWF Colour PPF"], ["NAR Colour PPF", "Vinyl Wraps"],
    ["3M film", "LLumar film"],
    ["Kovalent Prolong", "Kovalent Overlay"], ["Kovalent Overlay", "Maintenance Coat"], ["Paint Sealant", "Maintenance Coat"],
    ["Paint Sealant", "Wash & Wax"], ["Paint Sealant", "Wash & Seal"], ["Paint Sealant", "Inside & Out Detail"], ["Kovalent Overlay", "Wash & Wax"],
  ])("%s and %s, either way round", (a, b) => {
    expect(clash(a, b)).not.toBeNull();
    expect(clash(b, a)).not.toBeNull();
  });
  it.each([
    ["NAR M1", "Kovalent Prolong"], ["NAR M1", "Kovalent Overlay"], ["NAR M1", "3M film"], ["Kovalent Prolong", "Glass Coating"], ["Vinyl Wraps", "3M film"], ["Paint Sealant", "Regular Wash"], ["Oil & Filter Service", "NAR M1"], ["Glass Coating", "3M film"],
  ])("%s and %s share a visit", (a, b) => {
    expect(clash(a, b)).toBeNull();
    expect(clash(b, a)).toBeNull();
  });
});

describe("adding a service", () => {
  it("a coating takes out the wash and says why", () => {
    expect(add(["Regular Wash"], "Kovalent Prolong")).toMatchObject({ kind: "added", services: [s("Kovalent Prolong")], removed: [s("Regular Wash")], text: "Kovalent Prolong already includes a wash. Regular Wash is not needed." });
  });
  it("a wash next to a coating changes nothing", () => expect(add(["Kovalent Prolong"], "Regular Wash")).toMatchObject({ kind: "inside", by: s("Kovalent Prolong") }));
  it("one film for another swaps", () => {
    const r = add(["NAR M1", "Glass Coating"], "Garware Premium");
    expect(r).toMatchObject({ kind: "added", text: "Garware Premium takes the place of NAR M1." });
    expect(names(r.services)).toEqual(["Glass Coating", "Garware Premium"]);
  });
  it("film against a wrap is the customer's decision", () => expect(add(["NAR M1"], "Vinyl Wraps")).toMatchObject({ kind: "choose", services: [s("NAR M1")] }));
  it.each([["Wash & Seal", 600_000], ["Wash & Wax", 600_000]])("Interior Deep Clean with %s is offered as one service", (wash, price) => {
    const r = add([wash], "Interior Deep Clean");
    expect(r).toMatchObject({ kind: "swap", better: { name: "Inside & Out Detail", basePrice: price } });
    expect(add(["Interior Deep Clean"], wash).kind).toBe("swap");
  });
  it("never offers the bigger detail next to a coating, which already has the outside", () => expect(add(["Kovalent Prolong"], "Interior Deep Clean").kind).toBe("added"));
  it.each([["Regular Wash", "Vacuum & Polish"], ["Vacuum & Polish", "Regular Wash"]])("%s, then %s: the Wash & Wax is offered, which does both", (a, b) => {
    expect(add([a], b)).toMatchObject({ kind: "swap", services: [s(a)], better: { name: "Wash & Wax" }, text: "Wash & Wax does all of this in one." });
  });
  it("Vacuum & Polish is already in the Wash & Wax", () => {
    expect(add(["Wash & Wax"], "Vacuum & Polish")).toMatchObject({ kind: "inside", by: s("Wash & Wax") });
    expect(add(["Vacuum & Polish"], "Wash & Wax")).toMatchObject({ kind: "added", services: [s("Wash & Wax")], removed: [s("Vacuum & Polish")] });
  });
  it("Vacuum & Polish never pushes a wash out, and a cheaper wash is never offered as doing more", () => {
    expect(add(["Wash & Seal"], "Vacuum & Polish")).toMatchObject({ kind: "choose", services: [s("Wash & Seal")] });
  });
  it("another outside wash replaces the first", () => expect(add(["Regular Wash"], "Wash & Wax")).toMatchObject({ kind: "added", services: [s("Wash & Wax")] }));
  it("what goes in is always bookable, for every pair on the menu", () => {
    for (const a of menu) for (const b of menu) {
      if (a === b) continue;
      const r = addToVisit([a], b, menu);
      expect(visitClash(r.services), `${a.name} + ${b.name}`).toBeNull();
    }
  });
});

describe("order, questions, suggestions and care", () => {
  it("greasy work, then clean, film, coat, small surfaces, windows", () => {
    expect(names(inWorkOrder(["3M film", "Leather", "Kovalent Prolong", "Glass Coating", "NAR M1", "Interior Deep Clean", "Brake Fluid Change"].map(s)))).toEqual(["Brake Fluid Change", "Interior Deep Clean", "NAR M1", "Kovalent Prolong", "Glass Coating", "Leather", "3M film"]);
  });
  it("asks only what the car's record cannot answer", () => {
    const ask = (n: string[], car = {}) => visitQuestions(n.map(s), car).map((q) => q.text);
    expect(ask(["Kovalent Overlay"])).toEqual(["This goes over paint film. Does your car have film?"]);
    expect(ask(["Kovalent Overlay"], { film: true })).toEqual([]);
    expect(ask(["Kovalent Overlay", "NAR M1"])).toEqual([]);
    expect(ask(["Maintenance Coat"], { ceramic: true })).toEqual([]);
    expect(ask(["Kovalent Matte"])).toHaveLength(1);
    expect(ask(["Kovalent Matte"], { colour: "Titan Grey Matte" })).toEqual([]);
    expect(ask(["Kovalent Prolong"], { colour: "Titan Grey Matte" })).toHaveLength(1);
    expect(ask(["NAR M190"])).toEqual(["This film turns shiny paint matte. Is that the look you want?"]);
    expect(ask(["NAR M1"], { ceramic: true })[0]).toContain("taken off first");
    expect(ask(["Kovalent Prolong", "Glass Coating"])).toEqual([]);
  });
  it("suggests things that fit, never a clash", () => {
    for (const x of menu) for (const g of goesWith([x], menu, visitClash)) expect(visitClash([x, g.service]), `${x.name} + ${g.service.name}`).toBeNull();
    expect(goesWith([s("NAR M1")], menu, visitClash).map((g) => g.service.name)).toEqual(["Kovalent Overlay", "Glass Coating", "Wheels"]);
    expect(goesWith([s("Oil & Filter Service")], menu, visitClash).map((g) => g.service.name)).not.toContain("Regular Wash");
  });
  it("gives the longest wait once", () => expect(visitAfterCare(["NAR M1", "Kovalent Prolong", "3M film"].map(s))).toEqual(["No wash for 7 days", "Windows stay up for 5 days"]));
});
