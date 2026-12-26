import { test, expect } from "vitest";
import { isScopeLimit } from "./service-presentation";
import rows from "./service-presentation.json";

const menu = (home: string, family: string, m: number) => ({ estimatedDurationMinutes: m, customerMenu: { home, family, priceMode: "" } }) as never;

test("a bracketed aside does not turn an inclusion into a limit", () => {
  expect(isScopeLimit("Interior vacuum + light boot vacuum (no stain cleaning)")).toBe(false);
  expect(isScopeLimit("No wax or sealant")).toBe(true);
});


import { presentationScope, presentationCareIsTips } from "./service-presentation";
test("a bracketed exclusion is split out of the inclusion it sits in", () => {
  const s = { id: "x-unreviewed", name: "Regular Wash", description: "Exterior foam wash\nInterior vacuum + light boot vacuum (no stain cleaning)\nNo wax or sealant" } as never;
  const scope = presentationScope(s);
  expect(scope.included).toEqual(["Exterior foam wash", "Interior vacuum + light boot vacuum"]);
  expect(scope.limits).toEqual(["No stain cleaning", "No wax or sealant"]);
  expect(presentationCareIsTips(s)).toBe(false);
});
