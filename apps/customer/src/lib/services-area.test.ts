import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { Service } from "@autodeck/core";
import { AREAS, GUIDE, LEVELS, areaOf, areaPath, areaView, fitsOf, guideResult, headlineOf, kindOf, kindPath, ofKinds, pickFor, visitSteps } from "./services-area";
import { currentServices } from "./services-navigation";

const raw = JSON.parse(readFileSync(new URL("../../test/fixtures/service-menu-20261122.json", import.meta.url), "utf8")) as Service[] | { services: Service[] };
const menu = currentServices(Array.isArray(raw) ? raw : raw.services);

it("every service on the menu has exactly one area, and each area has work in it", () => {
  const keys = new Set(menu.map(areaOf));
  expect([...keys].sort()).toEqual(AREAS.map((a) => a.key).sort());
});
it("coatings are protection and never repair work", () => {
  for (const s of ofKinds(menu, ["ceramic", "glass", "wheels", "leather", "fabric", "sealant", "top-up", "film-coating", "underbody"])) expect(areaOf(s), s.name).toBe("protect");
});
it("a quick vacuum sits with washes, a deep clean with detailing", () => {
  const vacuum = menu.find((s) => /vacuum/i.test(s.name)), deep = menu.find((s) => /interior deep clean/i.test(s.name));
  expect(vacuum && areaOf(vacuum)).toBe("wash");
  expect(deep && areaOf(deep)).toBe("detail");
  // The ₹250 vacuum never makes the deep clean's promise.
  expect(headlineOf(vacuum!)).not.toBe(headlineOf(deep!));
  expect(fitsOf(vacuum!)).not.toEqual(fitsOf(deep!));
});
it("each level has one pick, and the other choices are different services", () => {
  for (const w of LEVELS) {
    const pick = pickFor(w.key, ofKinds(menu, [w.kind]));
    expect(pick, w.key).not.toBeNull();
    const ids = [pick!.best, pick!.less, pick!.more].flatMap((s) => (s ? [s.id] : []));
    expect(new Set(ids).size).toBe(ids.length);
    expect(kindOf(pick!.best)).toBe(w.kind);
  }
});
it("protection is ceramic, PPC, PPS and PPF, lightest to strongest, and never mixes them", () => {
  expect(LEVELS.map((l) => l.name)).toEqual(["Ceramic", "PPC", "PPS", "PPF"]);
  for (const l of LEVELS) expect(areaView(kindPath(l.kind))).toMatchObject({ level: l.key, list: { kinds: [l.kind], title: l.all } });
  expect(pickFor("ppc", ofKinds(menu, ["ppc"]))?.best.name).toBe("Keramic PPC");
  // Glass and film care open beside the paint work they belong to; sun film stays under Modifications.
  expect(areaView(kindPath("glass"))).toMatchObject({ area: "protect", level: "ceramic" });
  expect(areaView(kindPath("film-coating"))).toMatchObject({ area: "protect", level: "ppf" });
  expect(areaView(kindPath("tint"))).toMatchObject({ area: "modifications", list: { title: "Every sun film" } });
});
it("addresses open what they name: an area, or a full list inside it", () => {
  expect(areaView({}).area).toBe("protect");
  for (const a of AREAS) { const v = areaView(areaPath(a.key)); expect(v.area).toBe(a.key); expect(v.list).toBeNull(); }
  for (const kind of ["film", "ceramic", "glass"] as const) expect(areaView(kindPath(kind)).list?.kinds).toContain(kind);
});
it("the three questions always end in one answer", () => {
  for (const a of GUIDE[0].answers) for (const b of GUIDE[1].answers) for (const c of GUIDE[2].answers) expect(guideResult([a[0], b[0], c[0]])).not.toBeNull();
  expect(guideResult([])).toBeNull();
  expect(guideResult(["chips", "out"])).toBeNull();
  expect(guideResult(["wrong"])?.area).toBe("repair");
  expect(guideResult(["chips", "in", "long"])).toMatchObject({ area: "protect", level: "ppf" });
  expect((["dirt", "scratch", "chips"] as const).map((x) => guideResult([x, "out", "long"])?.level)).toEqual(["ceramic", "ppc", "ppf"]);
  expect(guideResult(["dirt", "in", "short"])?.area).toBe("wash");
});
it("a visit is always told in three steps and never in hours", () => {
  for (const s of menu) { const steps = visitSteps(s); expect(steps).toHaveLength(3); expect(JSON.stringify(steps)).not.toMatch(/\d+\s*(h|hour|min)/i); }
});
