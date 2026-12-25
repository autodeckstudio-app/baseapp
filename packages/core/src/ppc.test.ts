import { describe, expect, it } from "vitest";
import { stayDays } from "./car-stay.js";
import { servicePlacement } from "./catalogue-display.js";
import { finalChecksFor } from "./final-checks.js";
import { partDone, workParts } from "./job-card.js";
import { priceQuestionsFor } from "./price-request.js";
import { visitClash } from "./service-bundles.js";
import { addToVisit } from "./service-choice.js";
import { serviceFamily, isPpc } from "./service-homes.js";
import { bayAndHours, serviceKind, visitQuestions, visitWaits, type MapService } from "./service-map.js";
import { SERVICE_WORDS, kindFits, serviceArea } from "./service-words.js";

const menu = (family: string, home = "paint") => ({ home, family, priceMode: "fixed", priceNote: "", priceCondition: "" }) as MapService["customerMenu"] & object;
const make = (id: string, name: string, category: MapService["category"], customerMenu: ReturnType<typeof menu>, basePrice = 100) => ({ id, name, category, customerMenu, basePrice, description: "" });
// As it stands on the live menu: stored as a ceramic, in the Ceramic group.
const ppc = make("svc_ppc", "Keramic PPC", "ceramic", menu("Ceramic"));
const ceramic = make("svc_cer", "Keramic 10H", "ceramic", menu("Ceramic"));
const film = make("svc_film", "Garware Plus", "ppf", menu("PPF"));
const wash = { ...make("svc-wash-regular", "Regular Wash", "washing", menu("Exterior wash", "washing")), standaloneExteriorWash: true };

describe("paint protection coating is its own kind of protection", () => {
  it("is told apart by its name, without changing the menu", () => {
    expect(["Keramic PPC", "Icon Rocklear", "Paint protection coating"].every(isPpc)).toBe(true);
    expect([null, "Garware PPF", "Standard PPS", "Ceramic coating"].some(isPpc)).toBe(false);
    expect(servicePlacement(ppc)).toEqual({ home: "paint", family: "PPC" });
    expect(serviceFamily(ppc)).toBe("PPC");
    expect([serviceKind(ppc), serviceKind(ceramic), serviceArea(ppc)]).toEqual(["ppc", "ceramic", "protect"]);
  });
  it("follows a menu group set in the office", () => expect(serviceKind(make("x", "Rock Shield", "ceramic", menu("PPC")))).toBe("ppc"));
  it("shares the paint with nothing else in one visit", () => {
    expect(visitClash([ppc, film])).toContain("Choose one");
    expect(visitClash([ppc, ceramic])).toContain("Choose one");
    expect(visitClash([ceramic, ppc])).toContain("Choose one");
    expect(visitClash([ppc, { ...ppc, id: "other", name: "Icon Rocklear" }])).toContain("alternative paint protection coatings");
    expect(addToVisit([ceramic], ppc, [])).toMatchObject({ kind: "added", services: [{ id: "svc_ppc" }], removed: [{ id: "svc_cer" }] });
  });
  it("already includes the wash", () => expect(visitClash([ppc, wash])).toContain("already includes a wash"));
  it("asks about a coating that is already on the car", () => expect(visitQuestions([ppc], { ceramic: true })[0]?.text).toContain("comes off first"));
  it("keeps ceramic's bay hours, days and first-wash wait", () => {
    expect(bayAndHours({ ...ppc, requiredBayType: "general", estimatedDurationMinutes: 300 })).toEqual({ requiredBayType: "protection", estimatedDurationMinutes: 360 });
    expect(stayDays([ppc])).toBe(2);
    expect(visitWaits([ppc])).toEqual([{ kind: "wash", days: 7, text: "No wash for 7 days" }]);
  });
  it("has its own job card, final checks and price questions", () => {
    const part = workParts({ serviceId: ppc.id, lines: [{ serviceId: ppc.id, name: ppc.name }] }, () => ppc)[0];
    if (!part) throw Error("no part");
    expect(part.steps.map((s) => s.label)).toEqual(["Washed and clay cleaned", "Paint polished", "Wiped down, no oil left", "PPC on every panel"]);
    expect([part.team, partDone(part)]).toEqual(["studio", "PPC done"]);
    const checks = finalChecksFor(ppc).map((c) => c.id);
    expect(checks).toContain("ppc_recorded");
    expect(part.steps.flatMap((s) => s.check ?? []).every((c) => checks.includes(c))).toBe(true);
    expect(priceQuestionsFor(ppc).pick).toHaveLength(2);
  });
  it("never promises more than film or a number of years", () => {
    const said = JSON.stringify([SERVICE_WORDS.ppc, kindFits("ppc")]);
    expect(said).not.toMatch(/strongest|\d|scratch.?proof|lifetime|year/i);
    expect(kindFits("ppc").no).toContain("Film stops stones better");
  });
});
