import { describe, expect, it } from "vitest";
import { pickList } from "./pick-list";

const items = ["Kovalent Prolong", "Kovalent Matte", "Garware Plus", "Fireball Nano Coat V3", "Glass Coating", "Wheels", "Leather", "Fabric"].map((name, i) => ({ id: String(i), name }));

describe("pickList", () => {
  it("shows at most six when nothing is typed", () => {
    expect(pickList(items, "", null)).toHaveLength(6);
  });
  it("matches every typed word, any case", () => {
    expect(pickList(items, "kov", null).map((i) => i.name)).toEqual(["Kovalent Prolong", "Kovalent Matte"]);
    expect(pickList(items, "nano coat", null).map((i) => i.name)).toEqual(["Fireball Nano Coat V3"]);
  });
  it("keeps the chosen service first even when the search moves on", () => {
    expect(pickList(items, "glass", "2").map((i) => i.name)).toEqual(["Garware Plus", "Glass Coating"]);
  });
});
