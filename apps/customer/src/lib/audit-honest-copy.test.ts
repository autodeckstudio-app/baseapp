import { test, expect } from "vitest";
import { isScopeLimit } from "./service-presentation";
import { visitTime, protection } from "../ui/services-experience/model";
import rows from "./service-presentation.json";

const menu = (home: string, family: string, m: number) => ({ estimatedDurationMinutes: m, customerMenu: { home, family, priceMode: "" } }) as never;

test("a bracketed aside does not turn an inclusion into a limit", () => {
  expect(isScopeLimit("Interior vacuum + light boot vacuum (no stain cleaning)")).toBe(false);
  expect(isScopeLimit("No wax or sealant")).toBe(true);
});

test("coatings and film show cure days, never bay hours", () => {
  expect(visitTime(menu("paint", "PPF", 480))).toBe("Ready in 2-3 days");
  expect(visitTime(menu("paint", "Ceramic", 300))).toBe("Ready in 1-2 days");
  expect(visitTime(menu("washing", "Exterior wash", 60))).toBe("About 60 min");
  expect(visitTime(menu("washing", "Complete wash", 1440))).toBe("Full day");
});

test("no absolute or unsafe promises in customer service copy", () => {
  const displayed = rows.flatMap((r) => [r.short_description, ...r.offer_points, ...r.scope_notes, ...(r.care_notes ?? [])]).join(" ") + JSON.stringify(protection);
  for (const phrase of ["self-cleaning", "Marine-grade", "wipers work less", "Fitment subject to local legal", "armour", "hit the film, not the paint"]) {
    expect(displayed.includes(phrase), phrase).toBe(false);
  }
});

import { presentationScope, presentationCareIsTips } from "./service-presentation";
test("a bracketed exclusion is split out of the inclusion it sits in", () => {
  const s = { id: "x-unreviewed", name: "Regular Wash", description: "Exterior foam wash\nInterior vacuum + light boot vacuum (no stain cleaning)\nNo wax or sealant" } as never;
  const scope = presentationScope(s);
  expect(scope.included).toEqual(["Exterior foam wash", "Interior vacuum + light boot vacuum"]);
  expect(scope.limits).toEqual(["No stain cleaning", "No wax or sealant"]);
  expect(presentationCareIsTips(s)).toBe(false);
});
